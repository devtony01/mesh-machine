from __future__ import annotations

import os
import shutil
import subprocess
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

from huggingface_hub import hf_hub_download

from ...common.runner_base import RepoRunnerBase
from ...common.constants import (
    LIBGL_ALWAYS_SOFTWARE,
    MESA_LOADER_DRIVER_OVERRIDE,
    QT_QPA_PLATFORM,
    SDL_VIDEODRIVER,
)
from ...common.file_upload import download_private_file
from ..schema import AnimationSettings


@dataclass(frozen=True)
class RiggingOutputs:
    rig_txt: Path
    skeleton_obj: Optional[Path]


@dataclass(frozen=True)
class SkinningOutputs:
    rig_txt: Path
    skin_npy: Optional[Path]


@dataclass(frozen=True)
class AnimationOutputs:
    output_dir: Path


class PuppeteerRunner(RepoRunnerBase):
    def __init__(self, work_dir: Path, device: str = "cuda:0", puppeteer_root: Path | None = None):
        resolved_root = puppeteer_root or Path(os.getenv("PUPPETEER_ROOT", "/root/puppeteer"))
        super().__init__(repo_root=resolved_root, work_root=work_dir, logger_name="autorig.runner")
        self.puppeteer_root = resolved_root
        self.work_dir = work_dir
        self.device = device
        animation_root = self.puppeteer_root / "animation"
        self.env["PYTHONPATH"] = f"{self.puppeteer_root}:{animation_root}:{self.env.get('PYTHONPATH', '')}"
        self.env.setdefault("PYTORCH_CUDA_ALLOC_CONF", "max_split_size_mb:128")
        self._optimization_args_cache: dict[str, bool] = {}

    def _run_blender(self, script_path: Path, script_args: list[str], cwd: Path) -> None:
        env = self.env.copy()
        env.pop("PYTHONPATH", None)
        env.pop("PYTHONHOME", None)
        env["PYTHONNOUSERSITE"] = "1"
        env.setdefault("XDG_RUNTIME_DIR", "/tmp")
        env.setdefault("WAYLAND_DISPLAY", "")
        env.setdefault("DISPLAY", "")
        env.setdefault("GDK_BACKEND", "none")
        env.setdefault("SDL_VIDEODRIVER", SDL_VIDEODRIVER)
        env.setdefault("QT_QPA_PLATFORM", QT_QPA_PLATFORM)
        env.setdefault("LIBGL_ALWAYS_SOFTWARE", LIBGL_ALWAYS_SOFTWARE)
        env.setdefault("MESA_LOADER_DRIVER_OVERRIDE", MESA_LOADER_DRIVER_OVERRIDE)
        draco_lib = Path("/opt/blender_draco/libextern_draco.so")
        if draco_lib.exists():
            env.setdefault("BLENDER_EXTERN_DRACO_LIBRARY_PATH", str(draco_lib))
        else:
            env.setdefault("BLENDER_EXTERN_DRACO_LIBRARY_PATH", "/opt/blender_draco")
        cmd = [sys.executable, str(script_path), *script_args]
        self.logger.info("run blender(py) cmd=%s cwd=%s", " ".join(cmd), cwd)
        subprocess.run(cmd, cwd=str(cwd), env=env, check=True)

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

        # animation weights (animation expects under animation/third_partys)
        _hf_download(
            repo_id="facebook/cotracker3",
            filename="scaled_offline.pth",
            local_dir=self.puppeteer_root / "animation/third_partys/co_tracker/ckpt",
        )
        _hf_download(
            repo_id="depth-anything/Video-Depth-Anything-Large",
            filename="video_depth_anything_vitl.pth",
            local_dir=self.puppeteer_root / "animation/third_partys/Video_Depth_Anything/ckpt",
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
        ext = Path(mesh_url).suffix.lower()
        if not ext and "?" in mesh_url:
            ext = Path(mesh_url.split("?", 1)[0]).suffix.lower()

        if ext == ".glb":
            glb_path = mesh_dir / f"{name}.glb"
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

            self._run_blender(
                self.puppeteer_root / "skeleton/data_utils/read_rig_mesh_from_glb.py",
                [],
                cwd=convert_dir,
            )

            obj_path = meshes_dir / f"{glb_path.stem}.obj"
            rig_path = rigs_dir / f"{glb_path.stem}.txt"
            return obj_path, rig_path if rig_path.exists() else None

        mesh_path = mesh_dir / f"{name}.obj"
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

    def prepare_video(self, video_url: str, seq_dir: Path) -> Path:
        video_path = seq_dir / "input.mp4"
        download_private_file(video_url, str(video_path))
        return video_path

    def prepare_video_source(self, motion_source: str | Path, seq_dir: Path) -> Path:
        video_path = seq_dir / "input.mp4"
        source_path: Optional[Path] = None
        if isinstance(motion_source, Path):
            source_path = motion_source
        else:
            candidate = Path(motion_source)
            if candidate.exists():
                source_path = candidate
        if source_path is not None:
            shutil.copy2(source_path, video_path)
            return video_path
        return self.prepare_video(str(motion_source), seq_dir)

    def generate_motion_video(
        self,
        mesh_obj: Path,
        job_id: str,
        settings: AnimationSettings,
    ) -> Path:
        if mesh_obj.suffix.lower() != ".obj":
            raise ValueError(f"generate_motion_video expects OBJ mesh, got: {mesh_obj}")
        i2v_dir = self.work_dir / "generated_motion"
        i2v_dir.mkdir(parents=True, exist_ok=True)

        first_frame = i2v_dir / f"{job_id}_first_frame.png"
        output_video = i2v_dir / f"{job_id}_motion.mp4"

        render_script = self.puppeteer_root / "animation" / "utils" / "render_first_frame.py"
        if not render_script.exists():
            raise FileNotFoundError(f"Render script not found: {render_script}")

        # Use upstream first-frame renderer (renders multiple views). Pick one view for I2V seed.
        self._run(
            [
                sys.executable,
                str(render_script),
                "--input_path",
                str(self.work_dir / "inputs"),
                "--seq_name",
                mesh_obj.stem,
                "--size",
                "512",
                "--device",
                self.device,
            ],
            cwd=self.puppeteer_root / "animation",
        )
        first_frames_dir = self.work_dir / "inputs" / mesh_obj.stem / "first_frames"
        preferred = first_frames_dir / "render_front_left.png"
        if preferred.exists():
            shutil.copy2(preferred, first_frame)
        else:
            candidates = sorted(first_frames_dir.glob("render_*.png"))
            if not candidates:
                raise RuntimeError(f"No first-frame renders found at {first_frames_dir}")
            shutil.copy2(candidates[0], first_frame)

        i2v_script = Path(__file__).resolve().parent / "run_i2v.py"
        prompt = settings.i2v_prompt or f"single character motion, clean background, cinematic, smooth walk cycle"
        cmd = [
            sys.executable,
            str(i2v_script),
            "--image-path",
            str(first_frame),
            "--output-video",
            str(output_video),
            "--prompt",
            prompt,
            "--negative-prompt",
            settings.i2v_negative_prompt or "",
            "--num-frames",
            str(max(8, int(settings.i2v_num_frames))),
            "--num-inference-steps",
            str(max(1, int(settings.i2v_num_inference_steps))),
            "--guidance-scale",
            str(float(settings.i2v_guidance_scale)),
            "--height",
            str(max(128, int(settings.i2v_height))),
            "--width",
            str(max(128, int(settings.i2v_width))),
            "--fps",
            str(max(1, int(settings.i2v_fps))),
        ]
        self._run(cmd, cwd=self.puppeteer_root)

        if not output_video.exists():
            raise RuntimeError(f"I2V generation failed, output missing: {output_video}")
        return output_video

    def _optimization_supports(self, flag: str) -> bool:
        if flag in self._optimization_args_cache:
            return self._optimization_args_cache[flag]

        optimization_file = self.puppeteer_root / "animation" / "optimization.py"
        try:
            text = optimization_file.read_text(errors="ignore")
        except OSError:
            self._optimization_args_cache[flag] = False
            return False

        supported = flag in text
        self._optimization_args_cache[flag] = supported
        return supported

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

    def run_animation(
        self,
        mesh_obj: Path,
        rig_txt: Path,
        motion_source: str | Path,
        settings: AnimationSettings,
    ) -> AnimationOutputs:
        if mesh_obj.suffix.lower() != ".obj":
            raise ValueError(f"run_animation expects OBJ mesh, got: {mesh_obj}")
        inputs_dir = self.work_dir / "inputs"
        seq_name = mesh_obj.stem
        seq_dir = inputs_dir / seq_name
        objs_dir = seq_dir / "objs"
        self._ensure_dir(objs_dir)

        shutil.copy2(mesh_obj, objs_dir / "mesh.obj")
        shutil.copy2(rig_txt, objs_dir / "rig.txt")
        self.prepare_video_source(motion_source, seq_dir)

        imgs_dir = seq_dir / "imgs"
        self._ensure_dir(imgs_dir)
        img_size = int(settings.img_size)
        vf_expr = f"fps={settings.fps}"
        ffmpeg_cmd = [
            "ffmpeg",
            "-i",
            str(seq_dir / "input.mp4"),
            "-vf",
            vf_expr,
            str(imgs_dir / "frame_%04d.png"),
            "-y",
        ]
        if settings.frame_count is not None:
            ffmpeg_cmd.extend(["-frames:v", str(max(1, int(settings.frame_count)))])
        self._run(
            ffmpeg_cmd,
            cwd=self.work_dir,
        )

        self._run(
            [
                sys.executable,
                "utils/save_flow.py",
                "--input_path",
                str(inputs_dir),
                "--seq_name",
                seq_name,
            ],
            cwd=self.puppeteer_root / "animation",
        )

        output_dir = self.work_dir / "results" / "animation"
        self._ensure_dir(output_dir)

        base_cmd = [
            sys.executable,
            "optimization.py",
            "--save_path",
            str(output_dir),
            "--iter",
            str(settings.optimizer.steps),
            "--input_path",
            str(inputs_dir),
            "--seq_name",
            seq_name,
            "--save_name",
            "autorig",
            "--main_renderer",
            settings.main_renderer,
            "--additional_renderers",
            ",".join(settings.additional_renderers),
            "--img_fps",
            str(settings.fps),
            "--flow_wt",
            str(settings.loss_weights.optical_flow),
            "--depth_wt",
            str(settings.loss_weights.depth),
            "--mask_wt",
            str(settings.loss_weights.silhouette),
            "--proj_joint_wt",
            str(settings.loss_weights.reprojection_joint),
            "--proj_vert_wt",
            str(settings.loss_weights.reprojection_vert),
            "--smooth_weight",
            str(settings.loss_weights.motion_smoothness),
            "--root_smooth_weight",
            str(settings.loss_weights.root_smoothness),
            "--coherence_weight",
            str(settings.loss_weights.coherence),
            "--device",
            self.device,
            "--lr",
            str(settings.optimizer.learning_rate),
            "--min_lr",
            str(settings.optimizer.min_learning_rate),
            "--warm_lr",
            str(settings.optimizer.warm_learning_rate),
        ]
        if self._optimization_supports("--warmup_steps"):
            base_cmd.extend(["--warmup_steps", str(settings.optimizer.warmup_steps)])
        if settings.gauss_filter:
            base_cmd.append("--gauss_filter")
        cmd = base_cmd + ["--img_size", str(img_size)]
        self._run_capture(cmd, cwd=self.puppeteer_root / "animation")

        return AnimationOutputs(output_dir=output_dir / seq_name / "autorig")

    def export_fbx(self, mesh_obj: Path, rig_txt: Path, output_path: Path) -> None:
        script_path = self.puppeteer_root / "export.py"
        if not script_path.exists():
            raise FileNotFoundError(f"FBX export script not found: {script_path}")
        self._run_blender(
            script_path,
            ["--mesh", str(mesh_obj), "--rig", str(rig_txt), "--output", str(output_path)],
            cwd=self.puppeteer_root,
        )

    def export_glb(
        self,
        mesh_obj: Path,
        rig_txt: Path,
        output_path: Path,
        animation_dir: Optional[Path] = None,
        fps: Optional[int] = None,
    ) -> None:
        script_path = Path(__file__).resolve().parent / "blender_export.py"
        if not script_path.exists():
            raise FileNotFoundError(f"GLB export script not found: {script_path}")
        args = ["--mesh", str(mesh_obj), "--rig", str(rig_txt), "--output", str(output_path)]
        if animation_dir is not None:
            args.extend(["--motion-dir", str(animation_dir)])
        if fps is not None:
            args.extend(["--fps", str(int(fps))])
        self._run_blender(
            script_path,
            [*args, "--output-format", "glb"],
            cwd=self.puppeteer_root,
        )

    def export_bpy(
        self,
        mesh_obj: Path,
        rig_txt: Path,
        output_path: Path,
        animation_dir: Optional[Path] = None,
        fps: Optional[int] = None,
    ) -> None:
        script_path = Path(__file__).resolve().parent / "blender_export.py"
        if not script_path.exists():
            raise FileNotFoundError(f"BPY export script not found: {script_path}")
        args = ["--mesh", str(mesh_obj), "--rig", str(rig_txt), "--output", str(output_path)]
        if animation_dir is not None:
            args.extend(["--motion-dir", str(animation_dir)])
        if fps is not None:
            args.extend(["--fps", str(int(fps))])
        self._run_blender(
            script_path,
            [*args, "--output-format", "bpy"],
            cwd=self.puppeteer_root,
        )

    def convert_glb_to_bpy(self, glb_path: Path, output_path: Path) -> None:
        script_path = Path(__file__).resolve().parent / "blender_transcode.py"
        if not script_path.exists():
            raise FileNotFoundError(f"Transcode script not found: {script_path}")
        self._run_blender(
            script_path,
            [
                "--input",
                str(glb_path),
                "--output",
                str(output_path),
                "--to",
                "bpy",
            ],
            cwd=self.puppeteer_root,
        )

    def convert_bpy_to_glb(self, bpy_path: Path, output_path: Path) -> None:
        script_path = Path(__file__).resolve().parent / "blender_transcode.py"
        if not script_path.exists():
            raise FileNotFoundError(f"Transcode script not found: {script_path}")
        self._run_blender(
            script_path,
            [
                "--input",
                str(bpy_path),
                "--output",
                str(output_path),
                "--to",
                "glb",
            ],
            cwd=self.puppeteer_root,
        )
