from __future__ import annotations

import os
import shutil
import sys
from dataclasses import dataclass
from pathlib import Path
from typing import Optional

from huggingface_hub import hf_hub_download

from ...common.runner_base import RepoRunnerBase
from ...common.file_upload import download_private_file
from ..schema import PuppeteerAnimationRequest, PuppeteerAnimationSettings


@dataclass(frozen=True)
class AnimationOutputs:
    output_dir: Path
    generated_motion_video_path: Optional[Path] = None


class PuppeteerAnimationRunner(RepoRunnerBase):
    def __init__(self, work_dir: Path, device: str = "cuda:0", puppeteer_root: Path | None = None):
        resolved_root = puppeteer_root or Path(os.getenv("PUPPETEER_ROOT", "/root/puppeteer"))
        super().__init__(repo_root=resolved_root, work_root=work_dir, logger_name="animate.puppeteer.runner")
        self.puppeteer_root = resolved_root
        self.work_dir = work_dir
        self.device = device
        animation_root = self.puppeteer_root / "animation"
        self.env["PYTHONPATH"] = f"{self.puppeteer_root}:{animation_root}:{self.env.get('PYTHONPATH', '')}"
        self.env.setdefault("PYTORCH_CUDA_ALLOC_CONF", "max_split_size_mb:128")
        self._optimization_args_cache: dict[str, bool] = {}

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
            return Path(
                hf_hub_download(
                    repo_id=repo_id,
                    filename=filename,
                    local_dir=str(local_dir),
                    token=hf_token,
                )
            )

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

    def prepare_motion_video(self, motion_source: str | Path, seq_dir: Path) -> Path:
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
        download_private_file(str(motion_source), str(video_path))
        return video_path

    def generate_motion_video(self, mesh_obj: Path, job_id: str, settings: PuppeteerAnimationSettings) -> Path:
        if mesh_obj.suffix.lower() != ".obj":
            raise ValueError(f"generate_motion_video expects OBJ mesh, got: {mesh_obj}")
        i2v_dir = self.work_dir / "generated_motion"
        i2v_dir.mkdir(parents=True, exist_ok=True)

        first_frame = i2v_dir / f"{job_id}_first_frame.png"
        output_video = i2v_dir / f"{job_id}_motion.mp4"

        render_script = self.puppeteer_root / "animation" / "utils" / "render_first_frame.py"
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
        cmd = [
            sys.executable,
            str(i2v_script),
            "--image-path",
            str(first_frame),
            "--output-video",
            str(output_video),
            "--prompt",
            settings.i2v_prompt or "single character motion, clean background, cinematic, smooth walk cycle",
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

    def run_animation(
        self,
        mesh_obj: Path,
        rig_txt: Path,
        motion_source: str | Path,
        settings: PuppeteerAnimationSettings,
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
        self.prepare_motion_video(motion_source, seq_dir)

        imgs_dir = seq_dir / "imgs"
        self._ensure_dir(imgs_dir)
        ffmpeg_cmd = [
            "ffmpeg",
            "-i",
            str(seq_dir / "input.mp4"),
            "-vf",
            f"fps={settings.fps}",
            str(imgs_dir / "frame_%04d.png"),
            "-y",
        ]
        if settings.frame_count is not None:
            ffmpeg_cmd.extend(["-frames:v", str(max(1, int(settings.frame_count)))])
        self._run(ffmpeg_cmd, cwd=self.work_dir)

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
        base_cmd.extend(["--img_size", str(int(settings.img_size))])
        self._run_capture(base_cmd, cwd=self.puppeteer_root / "animation")

        return AnimationOutputs(output_dir=output_dir / seq_name / "autorig")

    def run(self, request: PuppeteerAnimationRequest, *, mesh_obj: Path, rig_txt: Path) -> AnimationOutputs:
        self.ensure_repo()
        self.ensure_weights()

        generated_motion_video_path = None
        motion_source: str | Path
        if request.motion_video_uri:
            motion_source = request.motion_video_uri
        else:
            generated_motion_video_path = self.generate_motion_video(mesh_obj, request.job_id, request.settings)
            motion_source = generated_motion_video_path

        outputs = self.run_animation(mesh_obj, rig_txt, motion_source, request.settings)
        return AnimationOutputs(
            output_dir=outputs.output_dir,
            generated_motion_video_path=generated_motion_video_path,
        )
