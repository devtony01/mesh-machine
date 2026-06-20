from __future__ import annotations

import argparse
import os
import subprocess
import sys
from pathlib import Path

from huggingface_hub import snapshot_download

from ...common.constants import WAN22_I2V_CKPT_DIR


def _parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--image-path", required=True)
    parser.add_argument("--output-video", required=True)
    parser.add_argument("--prompt", required=True)
    parser.add_argument("--negative-prompt", default="")
    parser.add_argument("--num-frames", type=int, default=49)
    parser.add_argument("--num-inference-steps", type=int, default=30)
    parser.add_argument("--guidance-scale", type=float, default=1.0)
    parser.add_argument("--height", type=int, default=544)
    parser.add_argument("--width", type=int, default=960)
    parser.add_argument("--fps", type=int, default=10)
    return parser.parse_args()


def main() -> None:
    args = _parse_args()
    output_path = Path(args.output_video).resolve()
    output_path.parent.mkdir(parents=True, exist_ok=True)

    wan_root = Path(os.getenv("WAN22_ROOT", "/root/Wan2.2")).resolve()
    wan_ckpt = os.getenv("WAN22_I2V_CKPT_DIR", str(WAN22_I2V_CKPT_DIR))
    if not (wan_root / "generate.py").exists():
        raise RuntimeError(f"Wan2.2 repo not found at {wan_root}")
    ckpt_path = Path(wan_ckpt).resolve()
    if not ckpt_path.exists():
        ckpt_path.mkdir(parents=True, exist_ok=True)
        token = (
            os.getenv("HF_TOKEN")
            or os.getenv("HUGGING_FACE_HUB_TOKEN")
            or os.getenv("HUGGINGFACE_TOKEN")
        )
        snapshot_download(
            repo_id="Wan-AI/Wan2.2-I2V-A14B",
            local_dir=str(ckpt_path),
            token=token,
            resume_download=True,
        )
    if not ckpt_path.exists():
        raise RuntimeError(f"Wan2.2 checkpoint dir not found at {ckpt_path}")

    size = f"{max(128, int(args.width))}*{max(128, int(args.height))}"
    frame_num = int(args.num_frames)
    if (frame_num - 1) % 4 != 0:
        frame_num = (max(5, frame_num) - 1) // 4 * 4 + 1

    env = os.environ.copy()
    env["PYTHONPATH"] = f"{wan_root}:{env.get('PYTHONPATH', '')}"

    cmd = [
        sys.executable,
        "generate.py",
        "--task",
        "i2v-A14B",
        "--size",
        size,
        "--ckpt_dir",
        str(ckpt_path),
        "--offload_model",
        "True",
        "--convert_model_dtype",
        "--image",
        str(Path(args.image_path).resolve()),
        "--prompt",
        args.prompt,
        "--frame_num",
        str(frame_num),
        "--sample_steps",
        str(max(1, int(args.num_inference_steps))),
        "--sample_guide_scale",
        str(float(args.guidance_scale)),
        "--save_file",
        str(output_path),
    ]

    subprocess.run(cmd, cwd=str(wan_root), env=env, check=True)


if __name__ == "__main__":
    main()
