from __future__ import annotations

from ..scene_align.runner import SceneAlignRunner
from ..schema import ModalStatus, Sam3DSceneAlignOutput, Sam3DSceneAlignRequest, Sam3DSceneAlignResponse, Sam3DSceneAlignResult
from ...common.file_upload import upload_private_file


class SceneAlignService:
    def __init__(self, runner: SceneAlignRunner | None = None):
        self.runner = runner or SceneAlignRunner()

    def generate(self, request: Sam3DSceneAlignRequest) -> Sam3DSceneAlignResponse:
        try:
            artifacts = self.runner.run(request)
            prefix = f'generate/{request.user_id}/{request.job_id}/scene-align'
            aligned_object_uris = [
                upload_private_file(f'{prefix}/objects', str(path))
                for path in artifacts.object_paths
                if path.exists()
            ]
            aligned_scene_uri = None
            if artifacts.scene_path and artifacts.scene_path.exists():
                aligned_scene_uri = upload_private_file(f'{prefix}/scene', str(artifacts.scene_path))
            return Sam3DSceneAlignResponse(
                job_id=request.job_id,
                status=ModalStatus.COMPLETED,
                result=Sam3DSceneAlignResult(
                    output=Sam3DSceneAlignOutput(
                        aligned_scene_uri=aligned_scene_uri,
                        aligned_object_uris=aligned_object_uris,
                        output_mime_type='application/json',
                    )
                ),
            )
        except Exception as exc:
            return Sam3DSceneAlignResponse(
                job_id=request.job_id,
                status=ModalStatus.FAILED,
                error=str(exc),
            )
