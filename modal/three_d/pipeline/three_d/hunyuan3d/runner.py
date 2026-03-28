from __future__ import annotations

import os
from pathlib import Path
import sys

from huggingface_hub import hf_hub_download

from ..artifacts import RunnerArtifacts
from ..common import RepoRunnerBase
from ..schema import ThreeDRequest
from ..schema import ThreeDResponse, ThreeDStatus
from ...common.constants import (
    HF_HOME,
    HUGGINGFACE_HUB_CACHE,
    HUNYUAN3D_CACHE_DIR,
    HUNYUAN3D_ENABLE_TEXTURE,
    HUNYUAN3D_TEXGEN_CACHE_SENTINEL,
    TRANSFORMERS_CACHE,
    get_work_root,
)
from ...common.constants import JOB_STREAM
from ...common.file_upload import download_private_file
from ...common.streams_emitter import StreamConfig, publish_to_room


class HunyuanRunner(RepoRunnerBase):
    def __init__(self, repo_root: Path | None = None, work_root: Path | None = None):
        default_root = Path(os.getenv("HUNYUAN3D_ROOT", "/root/Hunyuan3D-2"))
        resolved_work_root = work_root or get_work_root("hunyuan")
        super().__init__(repo_root or default_root, work_root=resolved_work_root)

    def ensure_weights(self) -> None:
        model_source = os.getenv("HUNYUAN3D_MODEL_SOURCE", "tencent/Hunyuan3D-2")
        if not (model_source.startswith("tencent/") or "/" in model_source):
            return

        cache_dir = HUNYUAN3D_CACHE_DIR
        hf_token = (
            os.getenv("HF_TOKEN")
            or os.getenv("HUGGING_FACE_HUB_TOKEN")
            or os.getenv("HUGGINGFACE_TOKEN")
        )

        def _hf_download(filename: str) -> Path:
            target = cache_dir / filename
            if target.exists():
                return target

            cache_dir.mkdir(parents=True, exist_ok=True)
            self.logger.info("hf download repo=%s file=%s dir=%s", model_source, filename, cache_dir)
            try:
                return Path(
                    hf_hub_download(
                        repo_id=model_source,
                        filename=filename,
                        local_dir=str(cache_dir),
                        token=hf_token,
                    )
                )
            except Exception as exc:
                raise RuntimeError(
                    f"Failed to download model file '{filename}' from '{model_source}'. "
                    "If this repo is gated/private, set HF_TOKEN (or HUGGING_FACE_HUB_TOKEN) in Modal secrets."
                ) from exc

        # Warm up common files; full model weights are lazily downloaded by from_pretrained().
        _hf_download("README.md")
        _hf_download("NOTICE")


    def _run_hunyuan_generation(self, image_path: str, prompt: str, output_mesh_path: str) -> None:
        script_path = Path(__file__).resolve().with_name("run_inference.py")
        enable_texture = HUNYUAN3D_ENABLE_TEXTURE
        model_source = os.getenv("HUNYUAN3D_MODEL_SOURCE", "tencent/Hunyuan3D-2")
        cmd = [
            sys.executable,
            script_path.name,
            "--repo-root",
            str(self.repo_root),
            "--image-path",
            image_path,
            "--prompt",
            prompt,
            "--output-mesh",
            output_mesh_path,
            "--model-source",
            model_source,
        ]
        if enable_texture:
            cmd.append("--enable-texture")
        self._run(
            cmd,
            cwd=script_path.parent,
        )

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
        emit_progress("extensions-ready", 15)
        self.ensure_weights()
        emit_progress("weights-ready", 25)

        job_dir = self.prepare_job_dir(request.job_id, "hunyuan3d")
        input_image = job_dir / "inputs" / "input.png"
        if request.image_uri:
            download_private_file(request.image_uri, str(input_image))
        emit_progress("inputs-ready", 35)

        output_mesh = job_dir / "outputs" / "mesh.glb"
        output_preview = job_dir / "outputs" / "preview.png"

        emit_progress("inference", 60)
        self._run_hunyuan_generation(
            str(input_image) if request.image_uri else "",
            request.prompt or "",
            str(output_mesh),
        )
        emit_progress("postprocess", 85)

        if request.image_uri:
            output_preview.write_bytes(input_image.read_bytes())
        emit_progress("artifacts-ready", 92)

        return RunnerArtifacts(
            mesh_path=output_mesh if output_mesh.exists() else None,
            preview_image_path=output_preview if output_preview.exists() else None,
            metadata={
                "engine": "hunyuan3d",
                "mode": request.mode.value,
                "repoRoot": str(self.repo_root),
                "jobDir": str(job_dir),
            },
        )
