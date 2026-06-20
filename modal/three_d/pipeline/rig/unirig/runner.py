from __future__ import annotations

import os
from pathlib import Path

from ...common.file_upload import download_private_file
from ...common.runner_base import RepoRunnerBase
from ..artifacts import RigRunnerArtifacts
from ..schema import UnirigRequest


class UnirigRunner(RepoRunnerBase):
    def __init__(self, work_dir: Path, unirig_root: Path | None = None):
        resolved_root = unirig_root or Path(os.getenv("UNIRIG_ROOT", "/root/UniRig"))
        super().__init__(repo_root=resolved_root, work_root=work_dir, logger_name="unirig.runner")
        self.unirig_root = resolved_root
        self.work_dir = work_dir

    def prepare_input(self, request: UnirigRequest) -> Path:
        input_dir = self.work_dir / "inputs"
        input_dir.mkdir(parents=True, exist_ok=True)
        suffix = Path(request.mesh_uri.split("?", 1)[0]).suffix or ".obj"
        mesh_path = input_dir / f"{request.job_id}{suffix}"
        download_private_file(request.mesh_uri, str(mesh_path))
        return mesh_path

    def run_generate_skeleton(self, mesh_path: Path, output_path: Path) -> None:
        self._run(
            [
                "bash",
                "launch/inference/generate_skeleton.sh",
                "--input",
                str(mesh_path),
                "--output",
                str(output_path),
            ],
            cwd=self.unirig_root,
        )

    def run_generate_skin(self, mesh_path: Path, output_path: Path) -> None:
        self._run(
            [
                "bash",
                "launch/inference/generate_skin.sh",
                "--input",
                str(mesh_path),
                "--output",
                str(output_path),
            ],
            cwd=self.unirig_root,
        )

    def run_merge(self, source_path: Path, target_path: Path, output_path: Path) -> None:
        self._run(
            [
                "bash",
                "launch/inference/merge.sh",
                "--source",
                str(source_path),
                "--target",
                str(target_path),
                "--output",
                str(output_path),
            ],
            cwd=self.unirig_root,
        )

    def run(self, request: UnirigRequest) -> RigRunnerArtifacts:
        self.ensure_repo()
        mesh_path = self.prepare_input(request)

        skeleton_path = self.work_dir / "outputs" / f"{request.job_id}_skeleton.fbx"
        skin_path = self.work_dir / "outputs" / f"{request.job_id}_skin.fbx"
        rigged_mesh_path = self.work_dir / "outputs" / f"{request.job_id}_rigged.glb"
        skeleton_path.parent.mkdir(parents=True, exist_ok=True)

        self.run_generate_skeleton(mesh_path, skeleton_path)
        self.run_generate_skin(mesh_path, skin_path)
        self.run_merge(skin_path, mesh_path, rigged_mesh_path)

        return RigRunnerArtifacts(
            mesh_path=rigged_mesh_path if rigged_mesh_path.exists() else mesh_path,
            rig_path=skin_path if skin_path.exists() else None,
            skeleton_path=skeleton_path if skeleton_path.exists() else None,
            skin_weights_path=skin_path if skin_path.exists() else None,
            metadata={"engine": "unirig"},
        )
