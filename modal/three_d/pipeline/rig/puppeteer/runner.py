from __future__ import annotations

import os
import shutil
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

from huggingface_hub import hf_hub_download

from ...common.blender import run_blender_script
from ...common.runner_base import RepoRunnerBase
from ...common.file_upload import download_private_file
from ..artifacts import RigRunnerArtifacts
from ..schema import PuppeteerRequest


@dataclass(frozen=True)
class RiggingOutputs:
    rig_txt: Path
    skeleton_obj: Optional[Path]


@dataclass(frozen=True)
class SkinningOutputs:
    rig_txt: Path
    skin_npy: Optional[Path]


class PuppeteerRunner(RepoRunnerBase):
    def __init__(self, work_dir: Path, device: str = "cuda:0", puppeteer_root: Path | None = None):
        resolved_root = puppeteer_root or Path(os.getenv("PUPPETEER_ROOT", "/root/puppeteer"))
        super().__init__(repo_root=resolved_root, work_root=work_dir, logger_name="autorig.runner")
        self.puppeteer_root = resolved_root
        self.work_dir = work_dir
        self.device = device
        self.env["PYTHONPATH"] = f"{self.puppeteer_root}:{self.env.get('PYTHONPATH', '')}"
        self.env.setdefault("PYTORCH_CUDA_ALLOC_CONF", "max_split_size_mb:128")

    def ensure_weights(self) -> None:
        hf_token = (
            os.getenv("HF_TOKEN")
            or os.getenv("HUGGING_FACE_HUB_TOKEN")
            or os.getenv("HUGGINGFACE_TOKEN")
        )

        def _hf_download(repo_id: str, filename: str, local_dir: Path) -> Path:
            target = local_dir / filename
            if target.exists():
                return target
            self._ensure_dir(local_dir)
            self.logger.info("hf download repo=%s file=%s dir=%s", repo_id, filename, local_dir)
            try:
                return Path(
                    hf_hub_download(
                        repo_id=repo_id,
                        filename=filename,
                        local_dir=str(local_dir),
                        token=hf_token,
                    )
                )
            except Exception as exc:
                raise RuntimeError(
                    f"Failed to download model file '{filename}' from '{repo_id}'. "
                    "If this repo is gated/private, set HF_TOKEN (or HUGGING_FACE_HUB_TOKEN) in Modal secrets."
                ) from exc

        # Michelangelo checkpoint (repo is cloned in the image build)
        michelangelo_dir = self.puppeteer_root / "skeleton/third_partys/Michelangelo"
        _hf_download(
            repo_id="Maikou/Michelangelo",
            filename="checkpoints/aligned_shape_latents/shapevae-256.ckpt",
            local_dir=michelangelo_dir,
        )

        # skeleton weights
        _hf_download(
            repo_id="Seed3D/Puppeteer",
            filename="skeleton_ckpts/puppeteer_skeleton_w_diverse_pose.pth",
            local_dir=self.puppeteer_root / "skeleton",
        )
        _hf_download(
            repo_id="Seed3D/Puppeteer",
            filename="skeleton_ckpts/puppeteer_skeleton_wo_diverse_pose.pth",
            local_dir=self.puppeteer_root / "skeleton",
        )
        _hf_download(
            repo_id="Seed3D/Puppeteer",
            filename="skeleton_ckpts/puppeteer_skeleton_w_diverse_pose_bone_token.pth",
            local_dir=self.puppeteer_root / "skeleton",
        )

        # skinning weights + PartField checkpoint (skinning expects under skinning/third_partys)
        _hf_download(
            repo_id="Seed3D/Puppeteer",
            filename="skinning_ckpts/puppeteer_skin_w_diverse_pose_depth1.pth",
            local_dir=self.puppeteer_root / "skinning",
        )
        _hf_download(
            repo_id="Seed3D/Puppeteer",
            filename="skinning_ckpts/puppeteer_skin_w_diverse_pose_depth2.pth",
            local_dir=self.puppeteer_root / "skinning",
        )
        _hf_download(
            repo_id="Seed3D/Puppeteer",
            filename="skinning_ckpts/puppeteer_skin_wo_diverse_pose_depth1.pth",
            local_dir=self.puppeteer_root / "skinning",
        )
        _hf_download(
            repo_id="mikaelaangel/partfield-ckpt",
            filename="model_objaverse.ckpt",
            local_dir=self.puppeteer_root / "skinning/third_partys/PartField/ckpt",
        )

        # ensure Michelangelo symlink for skinning
        link_path = self.puppeteer_root / "skinning/third_partys/Michelangelo"
        target_path = self.puppeteer_root / "skeleton/third_partys/Michelangelo"
        if not link_path.exists():
            link_path.parent.mkdir(parents=True, exist_ok=True)
            link_path.symlink_to(target_path, target_is_directory=True)

    def prepare_mesh(
        self,
        mesh_url: str,
        name: str,
        mtl_uri: Optional[str] = None,
        texture_uris: Optional[list[str]] = None,
    ) -> tuple[Path, Optional[Path]]:
        inputs_dir = self.work_dir / "inputs"
        mesh_dir = inputs_dir / "meshes"
        mesh_dir.mkdir(parents=True, exist_ok=True)
        local_mesh_path = Path(mesh_url)
        source_is_local = local_mesh_path.exists()
        ext = local_mesh_path.suffix.lower()
        if not ext and "?" in mesh_url:
            ext = Path(mesh_url.split("?", 1)[0]).suffix.lower()

        if ext == ".glb":
            glb_path = mesh_dir / f"{name}.glb"
            if source_is_local:
                shutil.copy2(local_mesh_path, glb_path)
            else:
                download_private_file(mesh_url, str(glb_path))
            convert_dir = self.work_dir / "glb_convert"
            convert_dir.mkdir(parents=True, exist_ok=True)
            # read_rig_mesh_from_glb expects glbs/rigs/meshes under cwd
            glbs_dir = convert_dir / "glbs"
            rigs_dir = convert_dir / "rigs"
            meshes_dir = convert_dir / "meshes"
            glbs_dir.mkdir(parents=True, exist_ok=True)
            rigs_dir.mkdir(parents=True, exist_ok=True)
            meshes_dir.mkdir(parents=True, exist_ok=True)
            shutil.copy2(glb_path, glbs_dir / glb_path.name)

            run_blender_script(
                self.puppeteer_root / "skeleton/data_utils/read_rig_mesh_from_glb.py",
                [],
                cwd=convert_dir,
                env=self.env,
            )

            obj_path = meshes_dir / f"{glb_path.stem}.obj"
            rig_path = rigs_dir / f"{glb_path.stem}.txt"
            return obj_path, rig_path if rig_path.exists() else None

        mesh_path = mesh_dir / f"{name}.obj"
        if source_is_local:
            shutil.copy2(local_mesh_path, mesh_path)
        else:
            download_private_file(mesh_url, str(mesh_path))
        if mtl_uri:
            mtl_name = None
            try:
                with mesh_path.open("r", errors="ignore") as handle:
                    for line in handle:
                        if line.lower().startswith("mtllib "):
                            mtl_name = line.split(maxsplit=1)[-1].strip()
                            break
                        if line.startswith("v "):
                            break
            except FileNotFoundError:
                mtl_name = None

            if not mtl_name:
                uri_basename = mtl_uri.split("?", 1)[0].rsplit("/", 1)[-1]
                mtl_name = uri_basename or None
                if mtl_name:
                    try:
                        original = mesh_path.read_text(errors="ignore")
                        mesh_path.write_text(f"mtllib {mtl_name}\n{original}")
                    except FileNotFoundError:
                        mtl_name = None

            if mtl_name:
                mtl_path = mesh_dir / mtl_name
                download_private_file(mtl_uri, str(mtl_path))
                self._download_mtl_textures(mtl_path, mtl_uri, mesh_dir)
        if texture_uris:
            self._download_texture_uris(texture_uris, mesh_dir)
        return mesh_path, None

    def run(self, request: PuppeteerRequest) -> RigRunnerArtifacts:
        self.ensure_repo()
        self.ensure_weights()

        mesh_path, provided_rig_path = self.prepare_mesh(
            request.mesh_uri,
            request.job_id,
            mtl_uri=request.mtl_uri,
            texture_uris=request.texture_uris,
        )

        if provided_rig_path and provided_rig_path.exists():
            rig_txt = provided_rig_path
            skeleton_obj = None
        elif request.rig_uri:
            rig_dir = self.work_dir / "results" / "provided_rig"
            rig_dir.mkdir(parents=True, exist_ok=True)
            rig_txt = rig_dir / f"{request.job_id}.txt"
            download_private_file(request.rig_uri, str(rig_txt))
            skeleton_obj = None
        else:
            rigging = self.run_skeleton(mesh_path)
            rig_txt = rigging.rig_txt
            skeleton_obj = rigging.skeleton_obj

        skinning = self.run_skinning(mesh_path.parent, rig_txt.parent)

        return RigRunnerArtifacts(
            mesh_path=mesh_path,
            rig_path=skinning.rig_txt if skinning.rig_txt.exists() else rig_txt,
            skeleton_path=skeleton_obj,
            skin_weights_path=skinning.skin_npy if skinning.skin_npy and skinning.skin_npy.exists() else None,
            metadata={"engine": "puppeteer"},
        )

    def _download_mtl_textures(self, mtl_path: Path, mtl_uri: str, mesh_dir: Path) -> None:
        try:
            mtl_text = mtl_path.read_text(errors="ignore")
        except FileNotFoundError:
            return

        base_uri = mtl_uri.split("?", 1)[0].rsplit("/", 1)[0]
        texture_names = []
        for line in mtl_text.splitlines():
            stripped = line.strip()
            if not stripped or stripped.startswith("#"):
                continue
            tokens = stripped.split()
            if not tokens:
                continue
            keyword = tokens[0].lower()
            if keyword.startswith("map_") or keyword in {"bump", "disp", "decal"}:
                name = tokens[-1]
                if name and not name.startswith(("-", "+")):
                    texture_names.append(name)

        for name in dict.fromkeys(texture_names):
            dest = mesh_dir / name
            if dest.exists():
                continue
            uri = f"{base_uri}/{name}"
            try:
                download_private_file(uri, str(dest))
            except Exception as exc:
                self.logger.warning("failed to download texture uri=%s error=%r", uri, exc)

    def _download_texture_uris(self, texture_uris: list[str], mesh_dir: Path) -> None:
        for uri in texture_uris:
            if not uri:
                continue
            name = uri.split("?", 1)[0].rsplit("/", 1)[-1]
            if not name:
                continue
            dest = mesh_dir / name
            if dest.exists():
                continue
            try:
                download_private_file(uri, str(dest))
            except Exception as exc:
                self.logger.warning("failed to download texture uri=%s error=%r", uri, exc)

    def run_skeleton(self, mesh_path: Path) -> RiggingOutputs:
        output_dir = self.work_dir / "results"
        self._ensure_dir(output_dir)
        skel_ckpt = self.puppeteer_root / "skeleton/skeleton_ckpts/puppeteer_skeleton_w_diverse_pose.pth"
        self._run(
            [
                sys.executable,
                "demo.py",
                "--input_path",
                str(mesh_path),
                "--pretrained_weights",
                str(skel_ckpt),
                "--output_dir",
                str(output_dir),
                "--save_name",
                "skel_results",
                "--input_pc_num",
                "8192",
                "--apply_marching_cubes",
                "--joint_token",
                "--seq_shuffle",
            ],
            cwd=self.puppeteer_root / "skeleton",
        )

        file_name = mesh_path.stem
        skel_dir = output_dir / "skel_results"
        rig_txt = skel_dir / f"{file_name}_pred.txt"
        skel_obj = skel_dir / f"{file_name}_skel.obj"
        return RiggingOutputs(rig_txt=rig_txt, skeleton_obj=skel_obj if skel_obj.exists() else None)

    def run_skinning(self, mesh_dir: Path, rig_dir: Path) -> SkinningOutputs:
        output_dir = self.work_dir / "results" / "skin_results"
        self._ensure_dir(output_dir)

        cmd = [
            "torchrun",
            "--nproc_per_node=1",
            "--master_port=10009",
            "main.py",
            "--num_workers",
            "1",
            "--batch_size",
            "1",
            "--generate",
            "--save_skin_npy",
            "--pretrained_weights",
            "skinning_ckpts/puppeteer_skin_w_diverse_pose_depth1.pth",
            "--input_skel_folder",
            str(rig_dir),
            "--mesh_folder",
            str(mesh_dir),
            "--post_filter",
            "--depth",
            "1",
            "--save_folder",
            str(output_dir),
        ]
        self._run(cmd, cwd=self.puppeteer_root / "skinning")

        file_name = next(rig_dir.glob("*.txt")).stem
        rig_txt = output_dir / "generate" / f"{file_name}_skin.txt"
        skin_npy = output_dir / "generate" / f"{file_name}_skin.npy"
        return SkinningOutputs(rig_txt=rig_txt, skin_npy=skin_npy if skin_npy.exists() else None)
