from __future__ import annotations

import shutil
from pathlib import Path
from urllib.parse import urlparse

from ...common.blender import run_blender_script
from ...common.file_upload import download_private_file, upload_private_file
from ..puppeteer.runner import PuppeteerAnimationRunner
from ..schema import (
    ModalStatus,
    PuppeteerAnimationOutput,
    PuppeteerAnimationRequest,
    PuppeteerAnimationResponse,
    PuppeteerAnimationResult,
)


class PuppeteerAnimationService:
    def __init__(self, runner: PuppeteerAnimationRunner | None = None):
        self.runner = runner

    def _get_work_dir(self, request: PuppeteerAnimationRequest) -> Path:
        return Path("/tmp") / "modal" / "animate" / "puppeteer" / request.job_id

    def _get_suffix(self, value: str) -> str:
        parsed = urlparse(value)
        return Path(parsed.path or value).suffix.lower()

    def _prepare_mesh_obj(self, request: PuppeteerAnimationRequest, runner: PuppeteerAnimationRunner) -> Path:
        work_dir = self._get_work_dir(request)
        source_dir = work_dir / "service" / "source"
        source_dir.mkdir(parents=True, exist_ok=True)

        mesh_suffix = self._get_suffix(request.mesh_uri) or ".glb"
        mesh_input_path = source_dir / f"mesh{mesh_suffix}"
        download_private_file(request.mesh_uri, str(mesh_input_path))

        if mesh_input_path.suffix.lower() == ".obj":
            return mesh_input_path

        mesh_obj_path = source_dir / "mesh.obj"
        convert_script = Path(__file__).resolve().parents[2] / "common" / "blender" / "convert.py"
        run_blender_script(
            convert_script,
            ["--input", str(mesh_input_path), "--output", str(mesh_obj_path), "--to", "obj"],
            cwd=runner.puppeteer_root,
            env=runner.env,
        )
        return mesh_obj_path

    def _prepare_rig(self, request: PuppeteerAnimationRequest) -> Path:
        work_dir = self._get_work_dir(request)
        source_dir = work_dir / "service" / "source"
        source_dir.mkdir(parents=True, exist_ok=True)
        rig_path = source_dir / "rig.txt"
        download_private_file(request.rig_uri, str(rig_path))
        return rig_path

    def generate(self, request: PuppeteerAnimationRequest) -> PuppeteerAnimationResponse:
        runner = self.runner or PuppeteerAnimationRunner(work_dir=self._get_work_dir(request))

        try:
            mesh_obj = self._prepare_mesh_obj(request, runner)
            rig_txt = self._prepare_rig(request)
            outputs = runner.run(request, mesh_obj=mesh_obj, rig_txt=rig_txt)

            prefix = f"animate/{request.user_id}/{request.job_id}/puppeteer"
            archive_base = outputs.output_dir.parent / outputs.output_dir.name
            archive_path = Path(shutil.make_archive(str(archive_base), "zip", root_dir=str(outputs.output_dir)))
            animation_uri = upload_private_file(f"{prefix}/animation", str(archive_path))
            motion_video_uri = None
            if outputs.generated_motion_video_path and outputs.generated_motion_video_path.exists():
                motion_video_uri = upload_private_file(f"{prefix}/motion", str(outputs.generated_motion_video_path))

            return PuppeteerAnimationResponse(
                job_id=request.job_id,
                status=ModalStatus.COMPLETED,
                result=PuppeteerAnimationResult(
                    output=PuppeteerAnimationOutput(
                        mesh_uri=request.mesh_uri,
                        animation_uri=animation_uri,
                        motion_video_uri=motion_video_uri or request.motion_video_uri,
                        output_mime_type="application/zip",
                    )
                ),
                metrics={"engine": "puppeteer-animation", "outputDir": str(outputs.output_dir)},
            )
        except Exception as exc:
            return PuppeteerAnimationResponse(
                job_id=request.job_id,
                status=ModalStatus.FAILED,
                error=str(exc),
            )
