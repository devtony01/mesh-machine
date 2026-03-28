from __future__ import annotations

import json
import os
from pathlib import Path

from ..artifacts import RunnerArtifacts
from ..common import RepoRunnerBase
from ..schema import ThreeDRequest
from ..schema import ThreeDResponse, ThreeDStatus
from ...common.constants import SAM3D_BODY_ROOT, SAM3D_OBJECTS_ROOT, get_work_root
from ...common.constants import JOB_STREAM
from ...common.file_upload import download_private_file
from ...common.streams_emitter import StreamConfig, publish_to_room


class SceneAlignRunner(RepoRunnerBase):
    def __init__(
        self,
        sam_body_root: Path | None = None,
        sam_objects_root: Path | None = None,
        work_root: Path | None = None,
    ):
        resolved_work_root = work_root or get_work_root("scene-align")
        super().__init__(
            SAM3D_BODY_ROOT,
            work_root=resolved_work_root,
        )
        self.sam_body_root = sam_body_root or self.repo_root
        self.sam_objects_root = sam_objects_root or SAM3D_OBJECTS_ROOT

    def _ensure_repo(self) -> None:
        if not self.sam_body_root.exists():
            raise RuntimeError(f"sam-3d-body repo is not available at {self.sam_body_root}")
        if not self.sam_objects_root.exists():
            raise RuntimeError(f"sam-3d-objects repo is not available at {self.sam_objects_root}")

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
        self._ensure_repo()
        emit_progress("repo-ready", 10)
        job_dir = self.prepare_job_dir(request.job_id, "sam3d-scene-align")
        input_image = job_dir / "inputs" / "input.png"
        input_mesh = job_dir / "inputs" / "source-mesh.glb"
        output_scene = job_dir / "outputs" / "aligned-scene.json"

        if request.image_uri:
            download_private_file(request.image_uri, str(input_image))
        if request.mesh_uri:
            download_private_file(request.mesh_uri, str(input_mesh))
        emit_progress("inputs-ready", 35)

        custom_cmd = os.getenv("SAM_3D_SCENE_ALIGN_CMD", "")
        if custom_cmd:
            emit_progress("inference", 60)
            self.run_command(custom_cmd, cwd=self.sam_body_root)
            emit_progress("postprocess", 85)
        else:
            payload = {
                "jobId": request.job_id,
                "imagePath": str(input_image) if input_image.exists() else None,
                "meshPath": str(input_mesh) if input_mesh.exists() else None,
                "sam3dBodyRoot": str(self.sam_body_root),
                "sam3dObjectsRoot": str(self.sam_objects_root),
            }
            output_scene.write_text(json.dumps(payload, indent=2))
            emit_progress("postprocess", 85)
        emit_progress("artifacts-ready", 92)

        return RunnerArtifacts(
            mesh_path=None,
            scene_path=output_scene if output_scene.exists() else None,
            object_paths=[input_mesh] if input_mesh.exists() else [],
            metadata={
                "engine": "sam3d-scene-align",
                "mode": request.mode.value,
                "sam3dBodyRoot": str(self.sam_body_root),
                "sam3dObjectsRoot": str(self.sam_objects_root),
                "jobDir": str(job_dir),
            },
        )
