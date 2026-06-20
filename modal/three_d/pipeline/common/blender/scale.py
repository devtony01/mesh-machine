from __future__ import annotations

import argparse
from pathlib import Path

import bpy  # type: ignore


def reset_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)


def import_asset(path: Path) -> None:
    suffix = path.suffix.lower()
    if suffix == ".glb" or suffix == ".gltf":
        bpy.ops.import_scene.gltf(filepath=str(path))
        return
    if suffix == ".fbx":
        bpy.ops.import_scene.fbx(filepath=str(path))
        return
    if suffix == ".obj":
        bpy.ops.wm.obj_import(filepath=str(path))
        return
    if suffix == ".blend":
        bpy.ops.wm.open_mainfile(filepath=str(path))
        return
    raise ValueError(f"Unsupported input format: {suffix}")


def export_asset(path: Path, target_format: str) -> None:
    if target_format == "glb":
        bpy.ops.export_scene.gltf(
            filepath=str(path),
            export_format="GLB",
            export_apply=True,
            export_animations=True,
            export_frame_range=True,
            export_force_sampling=True,
            export_frame_step=1,
            export_draco_mesh_compression_enable=True,
        )
        return
    if target_format == "fbx":
        bpy.ops.export_scene.fbx(filepath=str(path), bake_anim=True)
        return
    if target_format == "obj":
        bpy.ops.wm.obj_export(filepath=str(path))
        return
    if target_format == "bpy":
        bpy.ops.wm.save_as_mainfile(filepath=str(path))
        return
    raise ValueError(f"Unsupported output format: {target_format}")


def apply_scale(scale: tuple[float, float, float]) -> None:
    for obj in bpy.context.scene.objects:
        if obj.parent is not None:
            continue
        obj.scale = tuple(current * factor for current, factor in zip(obj.scale, scale))

    bpy.context.view_layer.update()


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--input", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--to", required=True, choices=["glb", "fbx", "obj", "bpy"])
    parser.add_argument("--scale-x", type=float, required=True)
    parser.add_argument("--scale-y", type=float, required=True)
    parser.add_argument("--scale-z", type=float, required=True)
    args = parser.parse_args()

    input_path = Path(args.input)
    output_path = Path(args.output)
    output_path.parent.mkdir(parents=True, exist_ok=True)

    reset_scene()
    import_asset(input_path)
    apply_scale((args.scale_x, args.scale_y, args.scale_z))
    export_asset(output_path, args.to)


if __name__ == "__main__":
    main()
