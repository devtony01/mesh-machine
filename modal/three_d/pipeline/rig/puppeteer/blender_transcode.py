import argparse
from pathlib import Path

import bpy  # type: ignore


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def convert_glb_to_bpy(input_path: Path, output_path: Path) -> None:
    bpy.ops.import_scene.gltf(filepath=str(input_path))
    bpy.ops.wm.save_as_mainfile(filepath=str(output_path))


def convert_bpy_to_glb(input_path: Path, output_path: Path) -> None:
    bpy.ops.wm.open_mainfile(filepath=str(input_path))
    bpy.ops.export_scene.gltf(
        filepath=str(output_path),
        export_format="GLB",
        export_apply=True,
        export_animations=True,
        export_frame_range=True,
        export_force_sampling=True,
        export_frame_step=1,
        export_draco_mesh_compression_enable=True,
    )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--to", required=True, choices=["glb", "bpy"])
    args = parser.parse_args()

    input_path = Path(args.input)
    output_path = Path(args.output)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    reset_scene()
    if args.to == "bpy":
        convert_glb_to_bpy(input_path, output_path)
    else:
        convert_bpy_to_glb(input_path, output_path)


if __name__ == "__main__":
    main()
