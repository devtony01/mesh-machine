from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any, Iterable

from ..artifacts import RunnerArtifacts
from ..common import RepoRunnerBase
from ..schema import ModalStatus, Sam3DSceneAlignRequest, Sam3DSceneAlignResponse
from ...common.blender import run_blender_script
from ...common.constants import SAM3D_BODY_ROOT, SAM3D_OBJECTS_ROOT, get_work_root
from ...common.constants import JOB_STREAM
from ...common.file_upload import download_private_file
from ...common.streams_emitter import StreamConfig, publish_to_room


SUPPORTED_OBJECT_SUFFIXES = {".glb", ".gltf", ".fbx", ".obj", ".blend"}


class SceneAlignRunner(RepoRunnerBase):
    def __init__(
        self,
        sam_body_root: Path | None = None,
        sam_objects_root: Path | None = None,
        work_root: Path | None = None,
    ):
        resolved_work_root = work_root or get_work_root('scene-align')
        super().__init__(SAM3D_BODY_ROOT, work_root=resolved_work_root)
        self.sam_body_root = sam_body_root or self.repo_root
        self.sam_objects_root = sam_objects_root or SAM3D_OBJECTS_ROOT

    def _ensure_repo(self) -> None:
        if not self.sam_body_root.exists():
            raise RuntimeError(f'sam-3d-body repo is not available at {self.sam_body_root}')
        if not self.sam_objects_root.exists():
            raise RuntimeError(f'sam-3d-objects repo is not available at {self.sam_objects_root}')

    def _discover_scene_path(self, outputs_dir: Path, fallback_path: Path) -> Path | None:
        if fallback_path.exists():
            return fallback_path
        for path in sorted(outputs_dir.rglob("*.json")):
            if path.is_file():
                return path
        return None

    def _load_scene_payload(self, scene_path: Path | None) -> Any:
        if not scene_path or not scene_path.exists():
            return None
        try:
            return json.loads(scene_path.read_text())
        except Exception:
            return None

    def _iter_nested_dicts(self, value: Any) -> Iterable[dict[str, Any]]:
        if isinstance(value, dict):
            yield value
            for nested in value.values():
                yield from self._iter_nested_dicts(nested)
            return
        if isinstance(value, list):
            for nested in value:
                yield from self._iter_nested_dicts(nested)

    def _normalize_scale(self, value: Any) -> tuple[float, float, float] | None:
        if isinstance(value, (int, float)):
            scalar = float(value)
            return (scalar, scalar, scalar)
        if isinstance(value, (list, tuple)) and len(value) == 3:
            try:
                return tuple(float(item) for item in value)
            except (TypeError, ValueError):
                return None
        if isinstance(value, dict):
            if all(axis in value for axis in ("x", "y", "z")):
                try:
                    return (float(value["x"]), float(value["y"]), float(value["z"]))
                except (TypeError, ValueError):
                    return None
        return None

    def _path_matches(self, candidate: str, object_path: Path) -> bool:
        candidate_path = Path(str(candidate))
        candidate_name = candidate_path.name.lower()
        object_name = object_path.name.lower()
        if candidate_name == object_name:
            return True
        return candidate_path.stem.lower() == object_path.stem.lower()

    def _extract_scale_for_object(
        self,
        scene_payload: Any,
        object_path: Path,
    ) -> tuple[float, float, float] | None:
        if not scene_payload:
            return None

        fallback_scale = None
        if isinstance(scene_payload, dict):
            for key in ("scale", "scaleFactor", "objectScale"):
                fallback_scale = self._normalize_scale(scene_payload.get(key))
                if fallback_scale:
                    break

        for entry in self._iter_nested_dicts(scene_payload):
            matched = False
            for key in ("path", "objectPath", "meshPath", "file", "uri", "name"):
                candidate = entry.get(key)
                if isinstance(candidate, str) and self._path_matches(candidate, object_path):
                    matched = True
                    break
            if not matched:
                continue
            for key in ("scale", "scaleFactor"):
                scale = self._normalize_scale(entry.get(key))
                if scale:
                    return scale
            transform = entry.get("transform")
            if isinstance(transform, dict):
                scale = self._normalize_scale(transform.get("scale"))
                if scale:
                    return scale

        return fallback_scale

    def _asset_format(self, path: Path) -> str | None:
        suffix = path.suffix.lower()
        if suffix in {".glb", ".gltf"}:
            return "glb"
        if suffix == ".fbx":
            return "fbx"
        if suffix == ".obj":
            return "obj"
        if suffix == ".blend":
            return "bpy"
        return None

    def _discover_object_paths(self, outputs_dir: Path, input_mesh: Path) -> list[Path]:
        object_paths: list[Path] = []
        input_resolved = input_mesh.resolve() if input_mesh.exists() else None
        for path in sorted(outputs_dir.rglob("*")):
            if not path.is_file() or path.suffix.lower() not in SUPPORTED_OBJECT_SUFFIXES:
                continue
            resolved = path.resolve()
            if input_resolved and resolved == input_resolved:
                continue
            object_paths.append(path)
        if object_paths:
            return object_paths
        if input_mesh.exists():
            return [input_mesh]
        return []

    def _scale_object(self, object_path: Path, scale: tuple[float, float, float], scaled_dir: Path) -> Path:
        target_format = self._asset_format(object_path)
        if target_format is None:
            return object_path

        output_path = scaled_dir / object_path.name
        scale_script = Path(__file__).resolve().parents[2] / "common" / "blender" / "scale.py"
        run_blender_script(
            scale_script,
            [
                "--input",
                str(object_path),
                "--output",
                str(output_path),
                "--to",
                target_format,
                "--scale-x",
                str(scale[0]),
                "--scale-y",
                str(scale[1]),
                "--scale-z",
                str(scale[2]),
            ],
            cwd=self.sam_body_root,
            env=self.env,
        )
        return output_path

    def _scale_scene_objects(self, job_dir: Path, scene_path: Path | None, object_paths: list[Path]) -> list[Path]:
        scene_payload = self._load_scene_payload(scene_path)
        scaled_dir = job_dir / "outputs" / "scaled"
        scaled_dir.mkdir(parents=True, exist_ok=True)
        scaled_paths: list[Path] = []

        for object_path in object_paths:
            scale = self._extract_scale_for_object(scene_payload, object_path)
            if not scale or scale == (1.0, 1.0, 1.0):
                scaled_paths.append(object_path)
                continue
            scaled_paths.append(self._scale_object(object_path, scale, scaled_dir))

        return scaled_paths

    def run(self, request: Sam3DSceneAlignRequest) -> RunnerArtifacts:
        stream_config = StreamConfig(stream_name=JOB_STREAM, consumer_group='three-d-gateway-group')

        def emit_progress(stage: str, progress: float) -> None:
            publish_to_room(
                stream_config,
                room_id=f'user-{request.user_id}',
                event_name='job:updated',
                data=Sam3DSceneAlignResponse(
                    job_id=request.job_id,
                    status=ModalStatus.RUNNING,
                    metrics={'currentStage': stage, 'progress': progress},
                ).model_dump(by_alias=True),
            )

        emit_progress('initializing', 5)
        self._ensure_repo()
        emit_progress('repo-ready', 10)
        job_dir = self.prepare_job_dir(request.job_id, 'sam3d-scene-align')
        input_image = job_dir / 'inputs' / 'input.png'
        input_mesh = job_dir / 'inputs' / 'source-mesh.glb'
        outputs_dir = job_dir / 'outputs'
        output_scene = outputs_dir / 'aligned-scene.json'

        if request.image_uri:
            download_private_file(request.image_uri, str(input_image))
        if request.mesh_uri:
            download_private_file(request.mesh_uri, str(input_mesh))
        emit_progress('inputs-ready', 35)

        custom_cmd = os.getenv('SAM_3D_SCENE_ALIGN_CMD', '')
        if custom_cmd:
            emit_progress('inference', 60)
            self.run_command(custom_cmd, cwd=self.sam_body_root)
            emit_progress('postprocess', 85)
        else:
            payload = {
                'jobId': request.job_id,
                'imagePath': str(input_image) if input_image.exists() else None,
                'meshPath': str(input_mesh) if input_mesh.exists() else None,
                'sam3dBodyRoot': str(self.sam_body_root),
                'sam3dObjectsRoot': str(self.sam_objects_root),
            }
            output_scene.write_text(json.dumps(payload, indent=2))
            emit_progress('postprocess', 85)
        emit_progress('artifacts-ready', 92)

        scene_path = self._discover_scene_path(outputs_dir, output_scene)
        object_paths = self._discover_object_paths(outputs_dir, input_mesh)
        scaled_object_paths = self._scale_scene_objects(job_dir, scene_path, object_paths)

        return RunnerArtifacts(
            scene_path=scene_path,
            object_paths=scaled_object_paths,
            metadata={
                'engine': 'sam3d-scene-align',
                'sam3dBodyRoot': str(self.sam_body_root),
                'sam3dObjectsRoot': str(self.sam_objects_root),
                'jobDir': str(job_dir),
            },
        )
