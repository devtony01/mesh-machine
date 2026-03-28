from __future__ import annotations

import os
import sys
from pathlib import Path

from huggingface_hub import hf_hub_download, list_repo_files

from ..artifacts import RunnerArtifacts
from ..common import RepoRunnerBase
from ..schema import ThreeDRequest
from ..schema import ThreeDResponse, ThreeDStatus
from ...common.constants import (
    SAM3D_OBJECTS_CACHE_DIR,
    SAM3D_OBJECTS_HF_CONFIG,
    SAM3D_OBJECTS_HF_FILES,
    SAM3D_OBJECTS_HF_REPO,
    SAM3D_OBJECTS_ROOT,
    get_work_root,
)
from ...common.constants import JOB_STREAM
from ...common.file_upload import download_private_file
from ...common.streams_emitter import StreamConfig, publish_to_room


class Sam3DObjectsRunner(RepoRunnerBase):
    def __init__(self, repo_root: Path | None = None, work_root: Path | None = None):
        default_root = SAM3D_OBJECTS_ROOT
        resolved_work_root = work_root or get_work_root("sam3d-objects")
        super().__init__(repo_root or default_root, work_root=resolved_work_root)

    def ensure_weights(self) -> Path:
        repo_id = SAM3D_OBJECTS_HF_REPO
        checkpoints_dir = SAM3D_OBJECTS_CACHE_DIR
        config_relpath = SAM3D_OBJECTS_HF_CONFIG
        hf_token = (
            os.getenv("HF_TOKEN")
            or os.getenv("HUGGING_FACE_HUB_TOKEN")
            or os.getenv("HUGGINGFACE_TOKEN")
        )
        self.logger.info("hf auth repo=%s token_present=%s", repo_id, bool(hf_token))

        def _hf_download(filename: str) -> Path:
            target = checkpoints_dir / filename
            if target.exists():
                return target

            target.parent.mkdir(parents=True, exist_ok=True)
            self.logger.info("hf download repo=%s file=%s dir=%s", repo_id, filename, checkpoints_dir)
            try:
                return Path(
                    hf_hub_download(
                        repo_id=repo_id,
                        filename=filename,
                        local_dir=str(checkpoints_dir),
                        token=hf_token,
                    )
                )
            except Exception as exc:
                raise RuntimeError(
                    f"Failed to download gated model file '{filename}' from '{repo_id}'. "
                    f"token_present={bool(hf_token)} cause={exc!r}"
                ) from exc

        # Try known candidates first, then discover dynamically from repo file listing.
        config_candidates = [
            config_relpath,
            "pipeline.yaml",
            "checkpoints/hf/pipeline.yaml",
            "checkpoints/pipeline.yaml",
        ]
        config_path = None
        download_errors: list[str] = []
        for candidate in config_candidates:
            try:
                config_path = _hf_download(candidate)
                break
            except Exception as exc:
                download_errors.append(f"{candidate}: {exc!r}")

        if config_path is None:
            try:
                repo_files = list_repo_files(repo_id=repo_id, token=hf_token)
                pipeline_candidates = [f for f in repo_files if f.endswith("pipeline.yaml")]
                self.logger.info("hf repo files pipeline candidates=%s", pipeline_candidates)
                if pipeline_candidates:
                    config_path = _hf_download(pipeline_candidates[0])
            except Exception as exc:
                download_errors.append(f"list_repo_files: {exc!r}")

        if config_path is None:
            raise RuntimeError(
                f"Unable to locate pipeline config in '{repo_id}'. token_present={bool(hf_token)} "
                f"errors={download_errors}"
            )

        extra_files = {item.strip() for item in SAM3D_OBJECTS_HF_FILES.split(",") if item.strip()}
        if not extra_files:
            extra_files.update(
                {
                    "checkpoints/ss_generator.yaml",
                    "checkpoints/hf/ss_generator.yaml",
                }
            )

        try:
            repo_files = list_repo_files(repo_id=repo_id, token=hf_token)
            for file_path in repo_files:
                if file_path.endswith("/ss_generator.yaml") or file_path.endswith("ss_generator.yaml"):
                    extra_files.add(file_path)
        except Exception as exc:
            self.logger.warning("hf list_repo_files failed: %r", exc)

        for filename in sorted(extra_files):
            _hf_download(filename)

        return config_path

    def _run_inference(self, image_path: str, output_path: str, config_path: str) -> None:
        script_path = Path(__file__).resolve().with_name("run_inference.py")
        cmd = [
            "micromamba",
            "run",
            "-n",
            "sam3d-objects",
            "python",
            script_path.name,
            "--repo-root",
            str(self.repo_root),
            "--image-path",
            image_path,
            "--config-path",
            config_path,
            "--output-path",
            output_path,
        ]
        self.run_command(cmd, cwd=script_path.parent)

    def run(self, request: ThreeDRequest) -> RunnerArtifacts:
        stream_config = StreamConfig(
            stream_name=JOB_STREAM,
            consumer_group="three-d-gateway-group",
        )

        def emit_progress(stage: str, progress: float) -> None:
            publish_to_room(
                stream_config,
                room_id=f"user-{request.user_id}",
                event_name="job:updated",
                data=ThreeDResponse(
                    job_id=request.job_id,
                    status=ThreeDStatus.RUNNING,
                    mode=request.mode,
                    pipeline=request.pipeline,
                    output=None,
                    metrics={"currentStage": stage, "progress": progress},
                ).model_dump(by_alias=True),
            )

        emit_progress("initializing", 5)
        self.ensure_repo()
        emit_progress("repo-ready", 10)
        config_path = self.ensure_weights()
        emit_progress("weights-ready", 25)
        self.logger.info("sam3d-objects: weights ready config=%s", config_path)

        if not request.image_uri:
            raise ValueError("imageUri is required for sam3d-objects")

        job_dir = self.prepare_job_dir(request.job_id, "sam3d-objects")
        input_image = job_dir / "inputs" / "input.png"
        output_splat = job_dir / "outputs" / "splat.ply"
        output_preview = job_dir / "outputs" / "preview.png"

        download_private_file(request.image_uri, str(input_image))
        emit_progress("inputs-ready", 35)
        emit_progress("inference", 60)
        self.logger.info("sam3d-objects: starting inference image=%s output=%s", input_image, output_splat)
        self._run_inference(str(input_image), str(output_splat), str(config_path))
        self.logger.info("sam3d-objects: inference finished output=%s exists=%s", output_splat, output_splat.exists())
        emit_progress("postprocess", 85)
        if input_image.exists():
            output_preview.write_bytes(input_image.read_bytes())
        emit_progress("artifacts-ready", 92)

        return RunnerArtifacts(
            mesh_path=output_splat if output_splat.exists() else None,
            preview_image_path=output_preview if output_preview.exists() else None,
            metadata={
                "engine": "sam3d-objects",
                "mode": request.mode.value,
                "repoRoot": str(self.repo_root),
                "jobDir": str(job_dir),
            },
        )
