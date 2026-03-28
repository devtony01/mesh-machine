from __future__ import annotations

from ..sam3d_body.runner import Sam3DBodyRunner
from ..schema import ThreeDRequest, ThreeDResponse, ThreeDStatus
from ..schema import ExportedArtifacts, ThreeDPipeline
from ...common.file_upload import upload_private_file
from ...common.streams_emitter import StreamConfig, publish_to_room
from ...common.constants import JOB_STREAM


class SamBodyService:
    def __init__(self, runner: Sam3DBodyRunner | None = None):
        self.runner = runner or Sam3DBodyRunner()

    def generate(self, request: ThreeDRequest) -> ThreeDResponse:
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
                    pipeline=request.pipeline or ThreeDPipeline.SAM_3D_BODY,
                    output=None,
                    metrics={"currentStage": stage, "progress": progress},
                ).model_dump(by_alias=True),
            )

        try:
            emit_progress("inference", 10)
            artifacts = self.runner.run(request)
            prefix = f"three-d/{request.user_id}/{request.job_id}/sam3d-body"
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
                "meshUri": exported.mesh_uri,
                "textureUris": exported.texture_uris,
                "previewImageUri": exported.preview_image_uri,
                "outputMimeType": "model/gltf-binary",
            }
            return ThreeDResponse(
                job_id=request.job_id,
                status=ThreeDStatus.COMPLETED,
                mode=request.mode,
                pipeline=request.pipeline or ThreeDPipeline.SAM_3D_BODY,
                output=output,
            )
        except Exception as exc:
            return ThreeDResponse(
                job_id=request.job_id,
                status=ThreeDStatus.FAILED,
                mode=request.mode,
                pipeline=request.pipeline or ThreeDPipeline.SAM_3D_BODY,
                error=str(exc),
            )
