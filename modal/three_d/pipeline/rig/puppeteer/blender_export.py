import argparse
from pathlib import Path
from typing import Optional

import bpy  # type: ignore
import numpy as np
import torch
from mathutils import Vector  # type: ignore


def reset_scene() -> None:
    for collection in (
        bpy.data.actions,
        bpy.data.armatures,
        bpy.data.cameras,
        bpy.data.collections,
        bpy.data.images,
        bpy.data.materials,
        bpy.data.meshes,
        bpy.data.objects,
        bpy.data.textures,
    ):
        for item in list(collection):
            collection.remove(item)


def load_rig(rig_path: Path):
    joint_pos = {}
    joint_hier = {}
    joint_skin = []
    id_mapping = {}
    name_mapping = {}
    parent_mapping = {}
    root_name = None
    total = 0

    with rig_path.open("r") as handle:
        for line in handle:
            word = line.split()
            if not word:
                continue
            if word[0] == "joints":
                joint_pos[word[1]] = (float(word[2]), float(word[3]), float(word[4]))
                id_mapping[word[1]] = total
                name_mapping[total] = word[1]
                total += 1
            elif word[0] == "root":
                root_name = word[1]
            elif word[0] == "hier":
                joint_hier.setdefault(word[1], []).append(word[2])
            elif word[0] == "skin":
                joint_skin.append(word[1:])

    parents = []
    names = []
    for parent_name, children in joint_hier.items():
        for child in children:
            parent_mapping[child] = parent_name

    for index in range(len(joint_pos)):
        name = name_mapping[index]
        names.append(name)
        parents.append(None if name == root_name else id_mapping[parent_mapping[name]])

    return joint_pos, parents, names, joint_skin, root_name


def build_armature(joint_pos, parents, names):
    bpy.ops.object.armature_add(enter_editmode=True)
    armature = bpy.data.armatures.get("Armature")
    edit_bones = armature.edit_bones
    bone_root = edit_bones.get("Bone")

    for index, name in enumerate(names):
        parent_idx = parents[index]
        parent_name = None if parent_idx is None else names[parent_idx]
        head = Vector(joint_pos[name])
        tail = head + Vector((0.0, 0.01, 0.0))

        bone = bone_root if parent_idx is None else edit_bones.new(name)
        bone.head = head
        bone.tail = tail
        bone.name = name
        if parent_name is not None:
            bone.parent = edit_bones.get(parent_name)
            bone.use_connect = True

    bpy.ops.object.mode_set(mode="OBJECT")
    return bpy.data.objects["Armature"]


def build_mesh(mesh_path: Path):
    bpy.ops.wm.obj_import(filepath=str(mesh_path))
    mesh_objects = [obj for obj in bpy.context.selected_objects if obj.type == "MESH"]
    if not mesh_objects:
        raise RuntimeError(f"No mesh objects found after importing {mesh_path}")
    return mesh_objects[0]


def assign_skin_weights(mesh_obj, armature_obj, joint_skin, names):
    bpy.context.view_layer.objects.active = mesh_obj
    bpy.ops.object.modifier_add(type="ARMATURE")
    mesh_obj.modifiers["Armature"].object = armature_obj
    mesh_obj.parent = armature_obj

    for name in names:
        mesh_obj.vertex_groups.new(name=name)

    for skin in joint_skin:
        vertex_id = int(skin[0])
        pairs = skin[1:]
        for index in range(0, len(pairs), 2):
            joint_name = pairs[index]
            weight = float(pairs[index + 1])
            if joint_name in mesh_obj.vertex_groups:
                mesh_obj.vertex_groups[joint_name].add([vertex_id], weight, "REPLACE")


def _pick_motion_dir(motion_root: Path) -> Optional[Path]:
    direct = motion_root / "local_quats.pt"
    if direct.exists():
        return motion_root

    smoothed = motion_root / "smoothed" / "local_quats.pt"
    if smoothed.exists():
        return motion_root / "smoothed"

    raw = motion_root / "raw" / "local_quats.pt"
    if raw.exists():
        return motion_root / "raw"

    return None


def _load_tensor(path: Path) -> Optional[np.ndarray]:
    if not path.exists():
        return None
    value = torch.load(path, map_location="cpu")
    if isinstance(value, torch.Tensor):
        return value.detach().cpu().numpy()
    return np.asarray(value)


def _mesh_center_and_scale(mesh_obj) -> tuple[np.ndarray, float]:
    vertices = mesh_obj.data.vertices
    if not vertices:
        return np.zeros(3, dtype=np.float32), 1.0

    coords = np.asarray([[vertex.co.x, vertex.co.y, vertex.co.z] for vertex in vertices], dtype=np.float32)
    minimum = coords.min(axis=0)
    maximum = coords.max(axis=0)
    center = (maximum + minimum) * 0.5
    scale = float(np.max(maximum - minimum))
    if not np.isfinite(scale) or scale <= 0:
        scale = 1.0
    return center, scale


def apply_motion(armature_obj, mesh_obj, names, motion_root: Path, fps: int) -> None:
    motion_dir = _pick_motion_dir(motion_root)
    if motion_dir is None:
        return

    local_quats = _load_tensor(motion_dir / "local_quats.pt")
    if local_quats is None or local_quats.ndim != 3 or local_quats.shape[2] != 4:
        return

    frame_count = int(local_quats.shape[0])
    joint_count = int(local_quats.shape[1])
    if frame_count <= 0 or joint_count <= 0:
        return

    root_quats = _load_tensor(motion_dir / "root_quats.pt")
    root_pos = _load_tensor(motion_dir / "root_pos.pt")

    center, scale = _mesh_center_and_scale(mesh_obj)
    scene = bpy.context.scene
    scene.render.fps = int(max(1, fps))
    scene.frame_start = 1
    scene.frame_end = frame_count

    armature_obj.animation_data_clear()
    armature_obj.rotation_mode = "QUATERNION"

    for pose_bone in armature_obj.pose.bones:
        pose_bone.rotation_mode = "QUATERNION"

    for frame_index in range(frame_count):
        frame = frame_index + 1
        scene.frame_set(frame)

        limit = min(joint_count, len(names))
        for joint_index in range(limit):
            bone = armature_obj.pose.bones.get(names[joint_index])
            if bone is None:
                continue
            quaternion = local_quats[frame_index, joint_index]
            if not np.isfinite(quaternion).all():
                continue
            bone.rotation_quaternion = (
                float(quaternion[0]),
                float(quaternion[1]),
                float(quaternion[2]),
                float(quaternion[3]),
            )
            bone.keyframe_insert(data_path="rotation_quaternion", frame=frame)

        if root_quats is not None and root_quats.ndim == 2 and root_quats.shape[1] == 4 and frame_index < root_quats.shape[0]:
            quaternion = root_quats[frame_index]
            if np.isfinite(quaternion).all():
                armature_obj.rotation_quaternion = (
                    float(quaternion[0]),
                    float(quaternion[1]),
                    float(quaternion[2]),
                    float(quaternion[3]),
                )
                armature_obj.keyframe_insert(data_path="rotation_quaternion", frame=frame)

        if root_pos is not None and root_pos.ndim == 2 and root_pos.shape[1] == 3 and frame_index < root_pos.shape[0]:
            translation = root_pos[frame_index]
            if np.isfinite(translation).all():
                world = translation.astype(np.float32) * scale + center
                armature_obj.location = (float(world[0]), float(world[1]), float(world[2]))
                armature_obj.keyframe_insert(data_path="location", frame=frame)

    scene.frame_set(1)


def export_output(path: Path, output_format: str):
    if output_format == "bpy":
        bpy.ops.wm.save_as_mainfile(filepath=str(path))
        return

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


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--mesh", required=True)
    parser.add_argument("--rig", required=True)
    parser.add_argument("--output", required=True)
    parser.add_argument("--motion-dir", required=False, default=None)
    parser.add_argument("--fps", required=False, type=int, default=24)
    parser.add_argument("--output-format", required=False, default="glb", choices=["glb", "bpy"])
    args = parser.parse_args()

    reset_scene()
    mesh_path = Path(args.mesh)
    rig_path = Path(args.rig)
    output_path = Path(args.output)

    joint_pos, parents, names, joint_skin, _ = load_rig(rig_path)
    mesh_obj = build_mesh(mesh_path)
    armature_obj = build_armature(joint_pos, parents, names)
    assign_skin_weights(mesh_obj, armature_obj, joint_skin, names)

    if args.motion_dir:
        apply_motion(armature_obj, mesh_obj, names, Path(args.motion_dir), args.fps)

    export_output(output_path, args.output_format)


if __name__ == "__main__":
    main()
