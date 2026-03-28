from __future__ import annotations

from ..scene_align.runner import SceneAlignRunner
from ..schema import ThreeDRequest, ThreeDResponse, ThreeDStatus
from ..schema import ExportedArtifacts, ThreeDPipeline
from ...common.file_upload import upload_private_file


class SceneAlignService:
    def __init__(self, runner: SceneAlignRunner | None = None):
        self.runner = runner or SceneAlignRunner()

    def align(self, request: ThreeDRequest) -> ThreeDResponse:
        try:
            artifacts = self.runner.run(request)
            prefix = f"three-d/{request.user_id}/{request.job_id}/scene-align"
            texture_uris = [
                upload_private_file(f"{prefix}/textures", str(path))
                for path in artifacts.texture_paths
                if path.exists()
            ]
            object_uris = [
                upload_private_file(f"{prefix}/objects", str(path))
                for path in artifacts.object_paths
                if path.exists()
            ]
            mesh_uri = None
            if artifacts.mesh_path and artifacts.mesh_path.exists():
                mesh_uri = upload_private_file(f"{prefix}/mesh", str(artifacts.mesh_path))
            elif object_uris:
                mesh_uri = object_uris[0]
            preview_image_uri = None
            if artifacts.preview_image_path and artifacts.preview_image_path.exists():
                preview_image_uri = upload_private_file(f"{prefix}/preview", str(artifacts.preview_image_path))
            scene_uri = None
            if artifacts.scene_path and artifacts.scene_path.exists():
                scene_uri = upload_private_file(f"{prefix}/scene", str(artifacts.scene_path))
            exported = ExportedArtifacts(
                mesh_uri=mesh_uri,
                preview_image_uri=preview_image_uri,
                texture_uris=texture_uris,
                object_uris=object_uris,
                scene_uri=scene_uri,
            )
            output = {
                "mode": request.mode.value,
                "alignedSceneUri": exported.scene_uri,
                "alignedObjectUris": exported.object_uris,
                "outputMimeType": "application/json",
            }
            return ThreeDResponse(
                job_id=request.job_id,
                status=ThreeDStatus.COMPLETED,
                mode=request.mode,
                pipeline=request.pipeline or ThreeDPipeline.SAM_3D_SCENE_ALIGN,
                output=output,
            )
        except Exception as exc:
            return ThreeDResponse(
                job_id=request.job_id,
                status=ThreeDStatus.FAILED,
                mode=request.mode,
                pipeline=request.pipeline or ThreeDPipeline.SAM_3D_SCENE_ALIGN,
                error=str(exc),
            )
