from __future__ import annotations

import argparse
from pathlib import Path
import sys

import cv2
import numpy as np
import torch


MESH_COLOR = (0.65098039, 0.74117647, 0.85882353)


def parse_args() -> argparse.Namespace:
    parser = argparse.ArgumentParser()
    parser.add_argument("--repo-root", required=True)
    parser.add_argument("--image-path", required=True)
    parser.add_argument("--checkpoint-path", required=True)
    parser.add_argument("--mhr-path", required=True)
    parser.add_argument("--output-mesh", required=True)
    parser.add_argument("--output-preview", required=True)
    parser.add_argument("--detector-name", default="")
    parser.add_argument("--segmentor-name", default="")
    parser.add_argument("--fov-name", default="")
    parser.add_argument("--detector-path", default="")
    parser.add_argument("--segmentor-path", default="")
    parser.add_argument("--fov-path", default="")
    parser.add_argument("--use-mask", action="store_true", default=False)
    parser.add_argument("--bbox-threshold", type=float, default=0.8)
    return parser.parse_args()


def main() -> None:
    args = parse_args()
    repo_root = Path(args.repo_root).resolve()
    if str(repo_root) not in sys.path:
        sys.path.insert(0, str(repo_root))

    from sam_3d_body import SAM3DBodyEstimator, load_sam_3d_body
    from sam_3d_body.visualization.renderer import Renderer

    device = torch.device("cuda") if torch.cuda.is_available() else torch.device("cpu")

    model, model_cfg = load_sam_3d_body(
        args.checkpoint_path,
        device=device,
        mhr_path=args.mhr_path,
    )

    human_detector = None
    human_segmentor = None
    fov_estimator = None

    if args.detector_name:
        from tools.build_detector import HumanDetector

        human_detector = HumanDetector(name=args.detector_name, device=device, path=args.detector_path)

    if args.segmentor_name:
        from tools.build_sam import HumanSegmentor

        if (args.segmentor_name == "sam2" and len(args.segmentor_path)) or args.segmentor_name != "sam2":
            human_segmentor = HumanSegmentor(
                name=args.segmentor_name,
                device=device,
                path=args.segmentor_path,
            )

    if args.fov_name:
        from tools.build_fov_estimator import FOVEstimator

        fov_estimator = FOVEstimator(name=args.fov_name, device=device, path=args.fov_path)

    estimator = SAM3DBodyEstimator(
        sam_3d_body_model=model,
        model_cfg=model_cfg,
        human_detector=human_detector,
        human_segmentor=human_segmentor,
        fov_estimator=fov_estimator,
    )

    outputs = estimator.process_one_image(
        args.image_path,
        bbox_thr=args.bbox_threshold,
        use_mask=args.use_mask,
    )
    if not outputs:
        raise RuntimeError("Image does not contain a human body.")

    person = outputs[0]
    renderer = Renderer(focal_length=person["focal_length"], faces=estimator.faces)
    image = cv2.imread(args.image_path)
    if image is not None:
        overlay = (
            renderer(
                person["pred_vertices"],
                person["pred_cam_t"],
                image.copy(),
                mesh_base_color=MESH_COLOR,
                scene_bg_color=(1, 1, 1),
            )
            * 255
        ).astype(np.uint8)
        Path(args.output_preview).parent.mkdir(parents=True, exist_ok=True)
        cv2.imwrite(args.output_preview, overlay)

    tmesh = renderer.vertices_to_trimesh(
        person["pred_vertices"],
        person["pred_cam_t"],
        MESH_COLOR,
    )
    Path(args.output_mesh).parent.mkdir(parents=True, exist_ok=True)
    tmesh.export(args.output_mesh)


if __name__ == "__main__":
    main()
