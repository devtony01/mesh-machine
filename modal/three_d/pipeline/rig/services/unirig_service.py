from __future__ import annotations

from pathlib import Path
from urllib.parse import urlparse

from ...common.blender import run_blender_script
from ...common.file_upload import upload_private_file
from ..schema import ExportFormat, ModalStatus, UnirigOutput, UnirigRequest, UnirigResponse, UnirigResult
from ..unirig.runner import UnirigRunner


class UnirigService:
    def __init__(self, runner: UnirigRunner | None = None):
        self.runner = runner

    def _get_work_dir(self, request: UnirigRequest) -> Path:
        return Path("/tmp") / "modal" / "unirig" / request.job_id

    def _get_suffix(self, value: str) -> str:
        parsed = urlparse(value)
        return Path(parsed.path or value).suffix.lower()

    def _mime_for_format(self, export_format: ExportFormat) -> str:
        if export_format == ExportFormat.FBX:
            return "model/fbx"
        if export_format == ExportFormat.BPY:
            return "application/x-blender"
        return "model/gltf-binary"

    def _normalize_input(self, request: UnirigRequest, runner: UnirigRunner) -> UnirigRequest:
        suffix = self._get_suffix(request.mesh_uri)
        if suffix in {".obj", ".fbx", ".glb", ".gltf", ".vrm"}:
            return request

        from ...common.file_upload import download_private_file

        work_dir = self._get_work_dir(request)
        source_dir = work_dir / "service" / "source"
        source_dir.mkdir(parents=True, exist_ok=True)
        source_path = source_dir / f"input{suffix or '.obj'}"
        normalized_path = source_dir / "normalized.glb"
        convert_script = Path(__file__).resolve().parents[2] / "common" / "blender" / "convert.py"

        download_private_file(request.mesh_uri, str(source_path))
        run_blender_script(
            convert_script,
            ["--input", str(source_path), "--output", str(normalized_path), "--to", "glb"],
            cwd=runner.unirig_root,
            env=runner.env,
        )
        return request.model_copy(update={"mesh_uri": str(normalized_path)})

    def _postprocess_output(self, request: UnirigRequest, runner: UnirigRunner, mesh_path: Path) -> tuple[Path, str]:
        export_format = request.settings.export_formats[0] if request.settings.export_formats else ExportFormat.GLB
        if export_format == ExportFormat.GLB and mesh_path.suffix.lower() == ".glb":
            return mesh_path, self._mime_for_format(export_format)

        work_dir = self._get_work_dir(request)
        export_dir = work_dir / "service" / "exports"
        export_dir.mkdir(parents=True, exist_ok=True)
        output_suffix = ".blend" if export_format == ExportFormat.BPY else f".{export_format.value}"
        output_path = export_dir / f"{request.job_id}{output_suffix}"
        convert_script = Path(__file__).resolve().parents[2] / "common" / "blender" / "convert.py"

        run_blender_script(
            convert_script,
            ["--input", str(mesh_path), "--output", str(output_path), "--to", export_format.value],
            cwd=runner.unirig_root,
            env=runner.env,
        )
        return output_path, self._mime_for_format(export_format)

    def generate(self, request: UnirigRequest) -> UnirigResponse:
        runner = self.runner or UnirigRunner(work_dir=self._get_work_dir(request))

        try:
            normalized_request = self._normalize_input(request, runner)
            artifacts = runner.run(normalized_request)
            prefix = f"rig/{request.user_id}/{request.job_id}/unirig"

            mesh_path = artifacts.mesh_path
            output_mime_type = "model/gltf-binary"
            if mesh_path and mesh_path.exists():
                mesh_path, output_mime_type = self._postprocess_output(request, runner, mesh_path)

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

            return UnirigResponse(
                job_id=request.job_id,
                status=ModalStatus.COMPLETED,
                result=UnirigResult(
                    output=UnirigOutput(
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
            return UnirigResponse(
                job_id=request.job_id,
                status=ModalStatus.FAILED,
                error=str(exc),
            )
