from __future__ import annotations

import argparse
import os
from pathlib import Path
import sys

from PIL import Image


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo-root", required=True)
    parser.add_argument("--image-path", default="")
    parser.add_argument("--prompt", default="")
    parser.add_argument("--output-mesh", required=True)
    parser.add_argument("--model-source", required=True)
    parser.add_argument("--enable-texture", action="store_true")
    parser.add_argument("--num-inference-steps", type=int, default=int(os.getenv("HUNYUAN3D_NUM_STEPS", "50")))
    parser.add_argument("--octree-resolution", type=int, default=int(os.getenv("HUNYUAN3D_OCTREE_RESOLUTION", "256")))
    parser.add_argument("--num-chunks", type=int, default=int(os.getenv("HUNYUAN3D_NUM_CHUNKS", "8000")))
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    print(
        f"[hunyuan] start model_source={args.model_source} "
        f"texture={args.enable_texture} steps={args.num_inference_steps} "
        f"octree={args.octree_resolution} chunks={args.num_chunks}",
        flush=True,
    )
    repo_root = Path(args.repo_root).resolve()
    if str(repo_root) not in sys.path:
        sys.path.insert(0, str(repo_root))

    from hy3dgen.rembg import BackgroundRemover
    from hy3dgen.shapegen import Hunyuan3DDiTFlowMatchingPipeline
    from hy3dgen.texgen import Hunyuan3DPaintPipeline
    from hy3dgen.text2image import HunyuanDiTPipeline

    if args.image_path:
        print(f"[hunyuan] loading input image path={args.image_path}", flush=True)
        image = Image.open(args.image_path).convert("RGBA")
    else:
        print("[hunyuan] generating prompt image via HunyuanDiT", flush=True)
        text2image = HunyuanDiTPipeline(
            "Tencent-Hunyuan/HunyuanDiT-v1.1-Diffusers-Distilled",
            device="cuda",
        )
        image = text2image(args.prompt).convert("RGBA")
        print("[hunyuan] prompt image generated", flush=True)

    if image.mode == "RGB":
        print("[hunyuan] applying background remover", flush=True)
        image = BackgroundRemover()(image)

    print("[hunyuan] loading shape pipeline", flush=True)
    shape_pipeline = Hunyuan3DDiTFlowMatchingPipeline.from_pretrained(args.model_source)
    print("[hunyuan] running shape pipeline", flush=True)
    mesh = shape_pipeline(
        image=image,
        num_inference_steps=args.num_inference_steps,
        octree_resolution=args.octree_resolution,
        num_chunks=args.num_chunks,
    )[0]
    print("[hunyuan] shape pipeline finished", flush=True)

    if args.enable_texture:
        print("[hunyuan] loading texture pipeline", flush=True)
        tex_pipeline = Hunyuan3DPaintPipeline.from_pretrained(args.model_source)
        print("[hunyuan] running texture pipeline", flush=True)
        mesh = tex_pipeline(mesh, image=image)
        print("[hunyuan] texture pipeline finished", flush=True)

    Path(args.output_mesh).parent.mkdir(parents=True, exist_ok=True)
    print(f"[hunyuan] exporting mesh to {args.output_mesh}", flush=True)
    mesh.export(args.output_mesh)
    exported_path = Path(args.output_mesh)
    size_bytes = exported_path.stat().st_size if exported_path.exists() else 0
    print(f"[hunyuan] export complete exists={exported_path.exists()} bytes={size_bytes}", flush=True)


if __name__ == "__main__":
    main()
