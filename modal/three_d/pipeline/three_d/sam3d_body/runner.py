from __future__ import annotations

import os
import sys
from pathlib import Path

from huggingface_hub import hf_hub_download

from ..artifacts import RunnerArtifacts
from ..common import RepoRunnerBase
from ..schema import ThreeDRequest
from ..schema import ThreeDResponse, ThreeDStatus
from ...common.constants import (
    SAM3D_BODY_BBOX_THRESHOLD,
    SAM3D_BODY_CACHE_DIR,
    SAM3D_BODY_DETECTOR,
    SAM3D_BODY_FOV,
    SAM3D_BODY_HF_REPO,
    SAM3D_BODY_ROOT,
    SAM3D_BODY_SEGMENTOR,
    SAM3D_BODY_USE_MASK,
    SAM3D_DETECTOR_PATH,
    SAM3D_FOV_PATH,
    SAM3D_SEGMENTOR_PATH,
    get_work_root,
)
from ...common.constants import JOB_STREAM
from ...common.file_upload import download_private_file
from ...common.streams_emitter import StreamConfig, publish_to_room


class Sam3DBodyRunner(RepoRunnerBase):
    def __init__(self, repo_root: Path | None = None, work_root: Path | None = None):
        default_root = SAM3D_BODY_ROOT
        resolved_work_root = work_root or get_work_root("sam3d-body")
        super().__init__(repo_root or default_root, work_root=resolved_work_root)

    def ensure_weights(self) -> Path:
        repo_id = SAM3D_BODY_HF_REPO
        checkpoints_root = SAM3D_BODY_CACHE_DIR
        checkpoints_dir = checkpoints_root / repo_id.split("/")[-1]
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

        _hf_download("model.ckpt")
        _hf_download("model_config.yaml")
        _hf_download("assets/mhr_model.pt")
        return checkpoints_dir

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
        checkpoints_dir = self.ensure_weights()
        emit_progress("weights-ready", 25)

        job_dir = self.prepare_job_dir(request.job_id, "sam3d-body")
        input_dir = job_dir / "inputs"
        output_dir = job_dir / "outputs"
        input_image = input_dir / "input.png"

        if not request.image_uri:
            raise ValueError("imageUri is required for sam3d-body")

        download_private_file(request.image_uri, str(input_image))
        emit_progress("inputs-ready", 35)

        checkpoint_path = checkpoints_dir / "model.ckpt"
        mhr_path = checkpoints_dir / "assets" / "mhr_model.pt"
        output_mesh = output_dir / "mesh_000.ply"
        output_preview = output_dir / "preview_000.png"
        detector_name = SAM3D_BODY_DETECTOR
        segmentor_name = SAM3D_BODY_SEGMENTOR
        fov_name = SAM3D_BODY_FOV
        detector_path = SAM3D_DETECTOR_PATH
        segmentor_path = SAM3D_SEGMENTOR_PATH
        fov_path = SAM3D_FOV_PATH
        use_mask = SAM3D_BODY_USE_MASK
        script_path = Path(__file__).resolve().with_name("run_inference.py")
        bbox_thresh = str(SAM3D_BODY_BBOX_THRESHOLD)
        cmd = [
            "micromamba",
            "run",
            "-n",
            "sam3d-body",
            "python",
            script_path.name,
            "--repo-root",
            str(self.repo_root),
            "--image-path",
            str(input_image),
            "--checkpoint-path",
            str(checkpoint_path),
            "--mhr-path",
            str(mhr_path),
            "--output-mesh",
            str(output_mesh),
            "--output-preview",
            str(output_preview),
            "--bbox-threshold",
            bbox_thresh,
        ]
        if detector_name:
            cmd.extend(["--detector-name", detector_name])
        if segmentor_name:
            cmd.extend(["--segmentor-name", segmentor_name])
        if fov_name:
            cmd.extend(["--fov-name", fov_name])
        if detector_path:
            cmd.extend(["--detector-path", detector_path])
        if segmentor_path:
            cmd.extend(["--segmentor-path", segmentor_path])
        if fov_path:
            cmd.extend(["--fov-path", fov_path])
        if use_mask:
            cmd.append("--use-mask")
        emit_progress("inference", 60)
        self._run(cmd, cwd=script_path.parent)
        emit_progress("postprocess", 85)
        emit_progress("artifacts-ready", 92)

        return RunnerArtifacts(
            mesh_path=output_mesh if output_mesh.exists() else None,
            preview_image_path=output_preview if output_preview.exists() else None,
            metadata={
                "engine": "sam3d-body",
                "mode": request.mode.value,
                "repoRoot": str(self.repo_root),
                "jobDir": str(job_dir),
                "checkpointPath": str(checkpoint_path),
            },
        )
