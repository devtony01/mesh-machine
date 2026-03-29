from __future__ import annotations

from ..hunyuan3d.runner import HunyuanRunner
from ..schema import Hunyuan3DOutput, Hunyuan3DRequest, Hunyuan3DResponse, Hunyuan3DResult, ModalStatus
from ...common.file_upload import upload_private_file


class HunyuanService:
    def __init__(self, runner: HunyuanRunner | None = None):
        self.runner = runner or HunyuanRunner()

    def generate(self, request: Hunyuan3DRequest) -> Hunyuan3DResponse:
        try:
            artifacts = self.runner.run(request)
            prefix = f"generate/{request.user_id}/{request.job_id}/hunyuan3d"
            texture_uris = [
                upload_private_file(f"{prefix}/textures", str(path))
                for path in artifacts.texture_paths
                if path.exists()
            ]
            mesh_uri = None
            if artifacts.mesh_path and artifacts.mesh_path.exists():
                mesh_uri = upload_private_file(f"{prefix}/mesh", str(artifacts.mesh_path))
            preview_image_uri = None
            if artifacts.preview_image_path and artifacts.preview_image_path.exists():
                preview_image_uri = upload_private_file(f"{prefix}/preview", str(artifacts.preview_image_path))
            return Hunyuan3DResponse(
                job_id=request.job_id,
                status=ModalStatus.COMPLETED,
                result=Hunyuan3DResult(
                    output=Hunyuan3DOutput(
                        mesh_uri=mesh_uri,
                        texture_uris=texture_uris,
                        preview_image_uri=preview_image_uri,
                        output_mime_type='model/gltf-binary',
                    )
                ),
            )
        except Exception as exc:
            return Hunyuan3DResponse(
                job_id=request.job_id,
                status=ModalStatus.FAILED,
                error=str(exc),
            )
