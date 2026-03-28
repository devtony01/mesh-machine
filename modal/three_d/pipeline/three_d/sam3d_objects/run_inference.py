from __future__ import annotations

import argparse
from pathlib import Path
import sys

import numpy as np
from PIL import Image
import torch


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo-root", required=True)
    parser.add_argument("--image-path", required=True)
    parser.add_argument("--config-path", required=True)
    parser.add_argument("--output-path", required=True)
    return parser.parse_args()


def main() -> None:
    print("sam3d-objects: run_inference starting")
    args = parse_args()
    repo_root = Path(args.repo_root).resolve()
    if str(repo_root) not in sys.path:
        sys.path.insert(0, str(repo_root))

    notebook_dir = repo_root / "notebook"
    if str(notebook_dir) not in sys.path:
        sys.path.insert(0, str(notebook_dir))

    from inference import Inference
    from sam3.model_builder import build_sam3_image_model
    from sam3.model.sam3_image_processor import Sam3Processor

    def _sam3_mask(image: np.ndarray) -> np.ndarray:
        device = "cuda" if torch.cuda.is_available() else "cpu"
        model = build_sam3_image_model().to(device)
        processor = Sam3Processor(model)
        img_pil = Image.fromarray(image.astype("uint8"), "RGB")
        inference_state = processor.set_image(img_pil)
        output = processor.set_text_prompt(state=inference_state, prompt="object")
        masks = output.get("masks")
        scores = output.get("scores")
        if masks is None or scores is None or len(scores) == 0:
            return np.ones(image.shape[:2], dtype=np.uint8)
        scores_np = scores.detach().float().cpu().numpy()
        best_idx = int(np.argmax(scores_np))
        best_mask = masks[best_idx].detach().float().cpu().numpy()
        if best_mask.ndim == 3:
            best_mask = best_mask.squeeze(0)
        return (best_mask > 0.5).astype(np.uint8)

    image = np.array(Image.open(args.image_path).convert("RGB")).astype(np.uint8)
    mask = _sam3_mask(image)

    inference = Inference(str(args.config_path), compile=False)
    output = inference(image, mask, seed=42)

    Path(args.output_path).parent.mkdir(parents=True, exist_ok=True)
    output["gs"].save_ply(args.output_path)


if __name__ == "__main__":
    main()
