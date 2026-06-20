from __future__ import annotations

from pathlib import Path
from urllib.parse import urlparse

from ...common.blender import run_blender_script
from ...common.file_upload import upload_private_file
from ..puppeteer.runner import PuppeteerRunner
from ..schema import ExportFormat, ModalStatus, PuppeteerOutput, PuppeteerRequest, PuppeteerResponse, PuppeteerResult


class PuppeteerService:
    def __init__(self, runner: PuppeteerRunner | None = None):
        self.runner = runner

    def _get_work_dir(self, request: PuppeteerRequest) -> Path:
        return Path("/tmp") / "modal" / "puppeteer" / request.job_id

    def _get_suffix(self, value: str) -> str:
        parsed = urlparse(value)
        return Path(parsed.path or value).suffix.lower()

    def _mime_for_format(self, export_format: ExportFormat) -> str:
        if export_format == ExportFormat.FBX:
            return "model/fbx"
        if export_format == ExportFormat.BPY:
            return "application/x-blender"
        return "model/gltf-binary"

    def _convert_input_to_glb(self, request: PuppeteerRequest, runner: PuppeteerRunner) -> str:
        suffix = self._get_suffix(request.mesh_uri)
        if suffix == ".glb":
            return request.mesh_uri

        work_dir = self._get_work_dir(request)
        source_dir = work_dir / "service" / "source"
        source_dir.mkdir(parents=True, exist_ok=True)
        source_path = source_dir / f"input{suffix or '.obj'}"
        download_uri = request.mesh_uri
        from ...common.file_upload import download_private_file

        download_private_file(download_uri, str(source_path))

        normalized_path = source_dir / "normalized.glb"
        convert_script = Path(__file__).resolve().parents[2] / "common" / "blender" / "convert.py"
        run_blender_script(
            convert_script,
            ["--input", str(source_path), "--output", str(normalized_path), "--to", "glb"],
            cwd=runner.puppeteer_root,
            env=runner.env,
        )
        return str(normalized_path)

    def _export_requested_output(
        self,
        *,
        runner: PuppeteerRunner,
        request: PuppeteerRequest,
        mesh_obj: Path,
        rig_txt: Path,
    ) -> tuple[Path, str]:
        export_format = request.settings.export_formats[0] if request.settings.export_formats else ExportFormat.GLB
        work_dir = self._get_work_dir(request)
        export_dir = work_dir / "service" / "exports"
        export_dir.mkdir(parents=True, exist_ok=True)

        if export_format == ExportFormat.FBX:
            output_path = export_dir / f"{request.job_id}.fbx"
            script_path = runner.puppeteer_root / "export.py"
            run_blender_script(
                script_path,
                ["--mesh", str(mesh_obj), "--rig", str(rig_txt), "--output", str(output_path)],
                cwd=runner.puppeteer_root,
                env=runner.env,
            )
            return output_path, self._mime_for_format(export_format)

        output_format = "bpy" if export_format == ExportFormat.BPY else "glb"
        output_suffix = ".blend" if export_format == ExportFormat.BPY else ".glb"
        output_path = export_dir / f"{request.job_id}{output_suffix}"
        export_script = Path(__file__).resolve().parents[2] / "common" / "blender" / "export.py"
        run_blender_script(
            export_script,
            [
                "--mesh",
                str(mesh_obj),
                "--rig",
                str(rig_txt),
                "--output",
                str(output_path),
                "--output-format",
                output_format,
            ],
            cwd=runner.puppeteer_root,
            env=runner.env,
        )
        return output_path, self._mime_for_format(export_format)

    def generate(self, request: PuppeteerRequest) -> PuppeteerResponse:
        runner = self.runner or PuppeteerRunner(work_dir=self._get_work_dir(request))

        try:
            normalized_mesh_uri = self._convert_input_to_glb(request, runner)
            normalized_request = request.model_copy(update={"mesh_uri": normalized_mesh_uri})
            artifacts = runner.run(normalized_request)
            prefix = f"rig/{request.user_id}/{request.job_id}/puppeteer"

            mesh_path = artifacts.mesh_path
            output_mime_type = "model/obj"
            if mesh_path and artifacts.rig_path and mesh_path.exists() and artifacts.rig_path.exists():
                mesh_path, output_mime_type = self._export_requested_output(
                    runner=runner,
                    request=request,
                    mesh_obj=mesh_path,
                    rig_txt=artifacts.rig_path,
                )

            mesh_uri = (
                upload_private_file(f"{prefix}/mesh", str(mesh_path))
                if mesh_path and mesh_path.exists()
                else None
            )
            rig_uri = (
                upload_private_file(f"{prefix}/rig", str(artifacts.rig_path))
                if artifacts.rig_path and artifacts.rig_path.exists()
                else None
            )
            skeleton_uri = (
                upload_private_file(f"{prefix}/skeleton", str(artifacts.skeleton_path))
                if artifacts.skeleton_path and artifacts.skeleton_path.exists()
                else None
            )
            skin_weights_uri = (
                upload_private_file(f"{prefix}/skin", str(artifacts.skin_weights_path))
                if artifacts.skin_weights_path and artifacts.skin_weights_path.exists()
                else None
            )

            return PuppeteerResponse(
                job_id=request.job_id,
                status=ModalStatus.COMPLETED,
                result=PuppeteerResult(
                    output=PuppeteerOutput(
                        mesh_uri=mesh_uri,
                        rig_uri=rig_uri,
                        skeleton_uri=skeleton_uri,
                        skin_weights_uri=skin_weights_uri,
                        output_mime_type=output_mime_type,
                    )
                ),
                metrics=artifacts.metadata,
            )
        except Exception as exc:
            return PuppeteerResponse(
                job_id=request.job_id,
                status=ModalStatus.FAILED,
                error=str(exc),
            )
