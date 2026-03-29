from __future__ import annotations

from ..detection import classify_source
from ..sam3d_objects.runner import Sam3DObjectsRunner
from ..schema import ModalStatus, Sam3DObjectsOutput, Sam3DObjectsRequest, Sam3DObjectsResponse, Sam3DObjectsResult
from ...common.constants import JOB_STREAM
from ...common.file_upload import upload_private_file
from ...common.streams_emitter import StreamConfig, publish_to_room


class SamObjectsService:
    def __init__(self, runner: Sam3DObjectsRunner | None = None):
        self.runner = runner or Sam3DObjectsRunner()

    def generate(self, request: Sam3DObjectsRequest) -> Sam3DObjectsResponse:
        stream_config = StreamConfig(stream_name=JOB_STREAM, consumer_group='three-d-gateway-group')

        def emit_progress(stage: str, progress: float) -> None:
            publish_to_room(
                stream_config,
                room_id=f'user-{request.user_id}',
                event_name='job:updated',
                data=Sam3DObjectsResponse(
                    job_id=request.job_id,
                    status=ModalStatus.RUNNING,
                    metrics={'currentStage': stage, 'progress': progress},
                ).model_dump(by_alias=True),
            )

        try:
            emit_progress('detecting', 5)
            detection = classify_source(request, require_yolo=True)
            emit_progress('detected', 10)
            if detection.get('is_human'):
                return Sam3DObjectsResponse(
                    job_id=request.job_id,
                    status=ModalStatus.FAILED,
                    error='Image appears to contain a human body; use sam3d-body or hunyuan3d instead.',
                )
            if not detection.get('is_real_object'):
                return Sam3DObjectsResponse(
                    job_id=request.job_id,
                    status=ModalStatus.FAILED,
                    error='Image does not contain a real-life object.',
                )
            emit_progress('inference', 20)
            artifacts = self.runner.run(request)
            prefix = f'generate/{request.user_id}/{request.job_id}/sam3d-objects'
            mesh_uri = None
            if artifacts.mesh_path and artifacts.mesh_path.exists():
                mesh_uri = upload_private_file(f'{prefix}/mesh', str(artifacts.mesh_path))
            preview_image_uri = None
            if artifacts.preview_image_path and artifacts.preview_image_path.exists():
                preview_image_uri = upload_private_file(f'{prefix}/preview', str(artifacts.preview_image_path))
            return Sam3DObjectsResponse(
                job_id=request.job_id,
                status=ModalStatus.COMPLETED,
                result=Sam3DObjectsResult(
                    output=Sam3DObjectsOutput(
                        mesh_uri=mesh_uri,
                        preview_image_uri=preview_image_uri,
                        output_mime_type='model/gltf-binary',
                    )
                ),
            )
        except Exception as exc:
            return Sam3DObjectsResponse(
                job_id=request.job_id,
                status=ModalStatus.FAILED,
                error=str(exc),
            )
