"""Build rigged & NLA-animated CAST01-CAST06 masters for First Steps Grove (Blender 5.3).

Outputs in sibling folder:
  - GroveCast-Fairies.blend (carrier_a, carrier_b, local_child, carer, newborn)
  - GroveCast-Critters.blend (bumblebee, dew_spider)
  - Textures/T_GroveCast{Fairies,Critters}_{BaseColor,Roughness}.png

Run headless:
  /Applications/Blender.app/Contents/MacOS/Blender --background --python-exit-code 1 \
    --python resources/characters/grove/build_grove_cast.py
"""

import math
from pathlib import Path
import struct
import zlib

import bmesh
import bpy
from mathutils import Euler, Matrix, Vector

HERE = Path(__file__).resolve().parent
TEX_DIR = HERE / "Textures"
TEX_DIR.mkdir(parents=True, exist_ok=True)


def say(msg: str) -> None:
    print(f"[build-grove-cast] {msg}", flush=True)


def clear_scene() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    for col in list(bpy.data.collections):
        bpy.data.collections.remove(col)
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for m in list(bpy.data.meshes):
        bpy.data.meshes.remove(m)
    for a in list(bpy.data.armatures):
        bpy.data.armatures.remove(a)
    for act in list(bpy.data.actions):
        bpy.data.actions.remove(act)


def write_png(path: Path, width: int, height: int, rgba_rows: list[bytes]) -> None:
    def chunk(tag: bytes, payload: bytes) -> bytes:
        crc = zlib.crc32(tag + payload) & 0xFFFFFFFF
        return struct.pack(">I", len(payload)) + tag + payload + struct.pack(">I", crc)

    raw = b"".join(b"\x00" + r for r in rgba_rows)
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    idat = zlib.compress(raw, level=6)
    png = b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", ihdr) + chunk(b"IDAT", idat) + chunk(b"IEND", b"")
    path.write_bytes(png)


def make_subtle_noise_tex(path: Path, base_rgb: tuple[int, int, int], variance: int = 8) -> None:
    w, h = 64, 64
    rows = []
    for y in range(h):
        row = bytearray()
        for x in range(w):
            n = int(math.sin(x * 0.41 + y * 0.27) * variance + math.cos(x * 0.19 - y * 0.53) * (variance * 0.5))
            r = max(0, min(255, base_rgb[0] + n))
            g = max(0, min(255, base_rgb[1] + n))
            b = max(0, min(255, base_rgb[2] + n))
            row.extend((r, g, b, 255))
        rows.append(bytes(row))
    write_png(path, w, h, rows)


def ensure_textures() -> None:
    make_subtle_noise_tex(TEX_DIR / "T_GroveCastFairies_BaseColor.png", (245, 240, 234), 6)
    make_subtle_noise_tex(TEX_DIR / "T_GroveCastFairies_Roughness.png", (200, 200, 200), 8)
    make_subtle_noise_tex(TEX_DIR / "T_GroveCastCritters_BaseColor.png", (240, 232, 220), 8)
    make_subtle_noise_tex(TEX_DIR / "T_GroveCastCritters_Roughness.png", (186, 186, 186), 10)


def make_mat(name: str, rgba: tuple[float, float, float, float], roughness: float = 0.76,
             alpha: float = 1.0, spec: float = 0.22) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgba
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Specular IOR Level"].default_value = spec
    if alpha < 0.99:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    return mat


def v_g2b(pt: Vector | tuple[float, float, float]) -> Vector:
    # Godot (+X right, +Y up, +Z toward cam) -> Blender (+X right, +Y back = -Z, +Z up = +Y)
    return Vector((pt[0], -pt[2], pt[1]))


def add_ellipsoid(bm: bmesh.types.BMesh, center_g: tuple[float, float, float],
                  radii_g: tuple[float, float, float], segs: int, rings: int,
                  mat_idx: int, group_layer, bone_idx: int,
                  tilt_x: float = 0.0, tilt_z: float = 0.0) -> None:
    rot = Euler((tilt_x, 0.0, tilt_z), "XYZ").to_matrix()
    tmp = bmesh.new()
    bmesh.ops.create_uvsphere(tmp, u_segments=segs, v_segments=rings, radius=1.0)
    vert_map = {}
    uv_layer = bm.loops.layers.uv.verify()
    for v in tmp.verts:
        local_g = rot @ Vector((v.co.x * radii_g[0], v.co.z * radii_g[1], -v.co.y * radii_g[2]))
        world_g = Vector(center_g) + local_g
        nv = bm.verts.new(v_g2b(world_g))
        nv[group_layer][bone_idx] = 1.0
        vert_map[v] = (nv, v.co.copy())
    for f in tmp.faces:
        nf = bm.faces.new([vert_map[v][0] for v in f.verts])
        nf.material_index = mat_idx
        nf.smooth = True
        for loop, src_v in zip(nf.loops, f.verts):
            p = vert_map[src_v][1]
            u = 0.5 + math.atan2(p.y, p.x) / (2.0 * math.pi)
            v_uv = 0.5 + math.asin(max(-1.0, min(1.0, p.z))) / math.pi
            loop[uv_layer].uv = (u, v_uv)
    tmp.free()


def add_tapered_limb(bm: bmesh.types.BMesh, p0_g: tuple[float, float, float],
                     p1_g: tuple[float, float, float], r0: float, r1: float,
                     segs: int, mat_idx: int, group_layer, b0: int, b1: int | None = None) -> None:
    p0 = Vector(p0_g)
    p1 = Vector(p1_g)
    axis = (p1 - p0)
    if axis.length < 1e-5:
        return
    d = axis.normalized()
    ref = Vector((0.0, 0.0, 1.0)) if abs(d.z) < 0.85 else Vector((1.0, 0.0, 0.0))
    u_vec = d.cross(ref).normalized()
    v_vec = d.cross(u_vec).normalized()
    uv_layer = bm.loops.layers.uv.verify()
    ring_steps = 4
    rings_verts = []
    for k in range(ring_steps + 1):
        t = k / float(ring_steps)
        c = p0.lerp(p1, t)
        r = r0 + (r1 - r0) * t
        ring = []
        for s in range(segs):
            ang = 2.0 * math.pi * s / float(segs)
            pt_g = c + (u_vec * math.cos(ang) + v_vec * math.sin(ang)) * r
            v = bm.verts.new(v_g2b(pt_g))
            if b1 is None:
                v[group_layer][b0] = 1.0
            else:
                v[group_layer][b0] = 1.0 - t
                if t > 0.0:
                    v[group_layer][b1] = t
            ring.append(v)
        rings_verts.append((t, ring))
    for k in range(ring_steps):
        t0, r_a = rings_verts[k]
        t1, r_b = rings_verts[k + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            f = bm.faces.new((r_a[s], r_a[sn], r_b[sn], r_b[s]))
            f.material_index = mat_idx
            f.smooth = True
            for lp, vv in zip(f.loops, [s / segs, (s + 1) / segs, (s + 1) / segs, s / segs]):
                lp[uv_layer].uv = (vv, t0 if lp.vert in r_a else t1)
    # Caps
    f0 = bm.faces.new(list(reversed(rings_verts[0][1])))
    f0.material_index = mat_idx
    f0.smooth = True
    f1 = bm.faces.new(rings_verts[-1][1])
    f1.material_index = mat_idx
    f1.smooth = True


def add_wing_blade(bm: bmesh.types.BMesh, root_g: tuple[float, float, float],
                   side_sign: float, span: float, chord: float, pitch_up: float,
                   mat_idx: int, group_layer, bone_idx: int) -> None:
    uv_layer = bm.loops.layers.uv.verify()
    rx, ry, rz = root_g
    # Rounded 2-face teardrop oval wing (4 segments perimeter + double sided thickness)
    pts_local = [
        (0.0, 0.0, 0.0),
        (side_sign * span * 0.45, pitch_up * 0.45, -chord * 0.55),
        (side_sign * span * 0.98, pitch_up * 0.90, -chord * 0.25),
        (side_sign * span * 0.88, pitch_up * 0.72, chord * 0.42),
        (side_sign * span * 0.35, pitch_up * 0.28, chord * 0.46),
    ]
    top_v, bot_v = [], []
    for lx, ly, lz in pts_local:
        vt = bm.verts.new(v_g2b((rx + lx, ry + ly + 0.004, rz + lz)))
        vb = bm.verts.new(v_g2b((rx + lx, ry + ly - 0.004, rz + lz)))
        vt[group_layer][bone_idx] = 1.0
        vb[group_layer][bone_idx] = 1.0
        top_v.append(vt)
        bot_v.append(vb)
    ft = bm.faces.new(top_v)
    ft.material_index = mat_idx
    ft.smooth = True
    fb = bm.faces.new(list(reversed(bot_v)))
    fb.material_index = mat_idx
    fb.smooth = True
    n = len(top_v)
    for i in range(n):
        j = (i + 1) % n
        fs = bm.faces.new((top_v[i], top_v[j], bot_v[j], bot_v[i]))
        fs.material_index = mat_idx
        fs.smooth = True
    for f in (ft, fb):
        for k, lp in enumerate(f.loops):
            lp[uv_layer].uv = (k / float(n), 0.5)


def make_armature(name: str, bone_specs: list[tuple[str, str | None, tuple[float, float, float], tuple[float, float, float]]],
                  collection: bpy.types.Collection) -> tuple[bpy.types.Object, dict[str, int]]:
    arm_data = bpy.data.armatures.new(name + "_ArmData")
    arm_obj = bpy.data.objects.new(name, arm_data)
    collection.objects.link(arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    bpy.ops.object.mode_set(mode="EDIT")
    bone_map = {}
    eb_lookup = {}
    for b_name, parent_name, head_g, tail_g in bone_specs:
        eb = arm_data.edit_bones.new(b_name)
        eb.head = v_g2b(head_g)
        eb.tail = v_g2b(tail_g)
        if parent_name and parent_name in eb_lookup:
            eb.parent = eb_lookup[parent_name]
        eb_lookup[b_name] = eb
    bpy.ops.object.mode_set(mode="OBJECT")
    for idx, pb in enumerate(arm_obj.pose.bones):
        pb.rotation_mode = "XYZ"
        bone_map[pb.name] = idx
    return arm_obj, bone_map


def create_nla_clip(arm_obj: bpy.types.Object, clip_name: str, length_frames: int,
                    keyframes: list[tuple[int, dict[str, tuple[tuple[float, float, float], tuple[float, float, float] | None]]]]) -> None:
    """Create a Blender 5.3 action with XYZ rotation + optional location keys, and push onto NLA track."""
    arm_obj.animation_data_create()
    act = bpy.data.actions.new(name=clip_name)
    arm_obj.animation_data.action = act
    if hasattr(act, "slots") and act.slots:
        arm_obj.animation_data.action_slot = act.slots[0]

    for pb in arm_obj.pose.bones:
        pb.location = (0.0, 0.0, 0.0)
        pb.rotation_euler = (0.0, 0.0, 0.0)

    for frame, bone_poses in keyframes:
        for pb_name, (rot_deg, loc_g) in bone_poses.items():
            pb = arm_obj.pose.bones.get(pb_name)
            if pb is None:
                continue
            pb.rotation_euler = Euler(
                (math.radians(rot_deg[0]), math.radians(rot_deg[1]), math.radians(rot_deg[2])),
                "XYZ",
            )
            pb.keyframe_insert(data_path="rotation_euler", frame=frame)
            if loc_g is not None:
                # Vertical +Y_godot bones (pelvis/spine/body) map PoseBone (x, y, z) directly to Godot (+X, +Y, +Z).
                pb.location = Vector((loc_g[0], loc_g[1], loc_g[2]))
                pb.keyframe_insert(data_path="location", frame=frame)

    if hasattr(act, "slots") and not act.slots:
        pass
    trk = arm_obj.animation_data.nla_tracks.new()
    trk.name = clip_name
    strip = trk.strips.new(clip_name, 1, act)
    strip.action_frame_start = 1.0
    strip.action_frame_end = float(length_frames)
    if hasattr(strip, "action_slot") and hasattr(act, "slots") and act.slots:
        strip.action_slot = act.slots[0]
    trk.mute = False
    arm_obj.animation_data.action = None
    for pb in arm_obj.pose.bones:
        pb.location = (0.0, 0.0, 0.0)
        pb.rotation_euler = (0.0, 0.0, 0.0)


def build_fairy_character(slug: str, height_scale: float, hip_width: float,
                          tunic_mat: bpy.types.Material, hair_mat: bpy.types.Material,
                          accent_mat: bpy.types.Material, skin_mat: bpy.types.Material,
                          eye_mat: bpy.types.Material, wing_mat: bpy.types.Material,
                          juice_palm_mat: bpy.types.Material | None,
                          has_cap: bool, has_shawl: bool, has_bun: bool,
                          clips: dict[str, tuple[int, list]],
                          collection: bpy.types.Collection) -> None:
    s = height_scale
    bones = [
        ("root", None, (0.0, 0.0, 0.0), (0.0, 0.14 * s, 0.0)),
        ("pelvis", "root", (0.0, 0.34 * s, 0.0), (0.0, 0.44 * s, 0.0)),
        ("spine", "pelvis", (0.0, 0.44 * s, 0.0), (0.0, 0.62 * s, 0.0)),
        ("head", "spine", (0.0, 0.62 * s, 0.0), (0.0, 0.86 * s, 0.0)),
        ("arm_l", "spine", (-0.11 * s, 0.56 * s, 0.0), (-0.17 * s, 0.36 * s, 0.0)),
        ("arm_r", "spine", (0.11 * s, 0.56 * s, 0.0), (0.17 * s, 0.36 * s, 0.0)),
        ("leg_l", "pelvis", (-hip_width * s, 0.34 * s, 0.0), (-hip_width * s, 0.04 * s, 0.0)),
        ("leg_r", "pelvis", (hip_width * s, 0.34 * s, 0.0), (hip_width * s, 0.04 * s, 0.0)),
        ("wing_l", "spine", (-0.04 * s, 0.54 * s, -0.06 * s), (-0.16 * s, 0.66 * s, -0.14 * s)),
        ("wing_r", "spine", (0.04 * s, 0.54 * s, -0.06 * s), (0.16 * s, 0.66 * s, -0.14 * s)),
    ]
    arm_obj, _ = make_armature(f"Arm_{slug}", bones, collection)

    mesh = bpy.data.meshes.new(f"SKM_{slug}_Mesh")
    mesh_obj = bpy.data.objects.new(f"SKM_{slug}", mesh)
    collection.objects.link(mesh_obj)
    for b_name, _, _, _ in bones:
        mesh_obj.vertex_groups.new(name=b_name)
    mesh_obj.parent = arm_obj
    mod = mesh_obj.modifiers.new("Armature", "ARMATURE")
    mod.object = arm_obj

    mats = [tunic_mat, hair_mat, accent_mat, skin_mat, eye_mat, wing_mat]
    if juice_palm_mat is not None:
        mats.append(juice_palm_mat)
    for m in mats:
        mesh.materials.append(m)

    bm = bmesh.new()
    deform = bm.verts.layers.deform.verify()
    # Vertex groups indexed in same order as `bones`:
    # 0 root, 1 pelvis, 2 spine, 3 head, 4 arm_l, 5 arm_r, 6 leg_l, 7 leg_r, 8 wing_l, 9 wing_r
    # Legs + grounded boots
    for side_idx, sx in ((6, -hip_width * s), (7, hip_width * s)):
        add_tapered_limb(bm, (sx, 0.34 * s, 0.0), (sx, 0.06 * s, 0.0), 0.045 * s, 0.036 * s, 8, 3, deform, side_idx)
        add_ellipsoid(bm, (sx, 0.036 * s, 0.024 * s), (0.046 * s, 0.036 * s, 0.066 * s), 8, 6, 2, deform, side_idx)
    # Pelvis & flared tunic
    add_ellipsoid(bm, (0.0, 0.36 * s, 0.0), (0.115 * s, 0.11 * s, 0.095 * s), 12, 8, 0, deform, 1)
    add_ellipsoid(bm, (0.0, 0.49 * s, 0.0), (0.105 * s, 0.14 * s, 0.088 * s), 12, 8, 0, deform, 2)
    if has_shawl:
        add_ellipsoid(bm, (0.0, 0.54 * s, -0.01 * s), (0.138 * s, 0.085 * s, 0.112 * s), 12, 8, 2, deform, 2)
    else:
        add_ellipsoid(bm, (0.0, 0.56 * s, 0.02 * s), (0.112 * s, 0.045 * s, 0.092 * s), 10, 6, 2, deform, 2)

    # Arms & hands (+ berry juice palm stain on Carrier A right hand!)
    add_tapered_limb(bm, (-0.11 * s, 0.56 * s, 0.0), (-0.165 * s, 0.37 * s, 0.02 * s), 0.034 * s, 0.027 * s, 8, 3, deform, 4)
    add_ellipsoid(bm, (-0.17 * s, 0.355 * s, 0.025 * s), (0.034 * s, 0.034 * s, 0.034 * s), 8, 6, 3, deform, 4)
    add_tapered_limb(bm, (0.11 * s, 0.56 * s, 0.0), (0.165 * s, 0.37 * s, 0.02 * s), 0.034 * s, 0.027 * s, 8, 3, deform, 5)
    r_hand_mat = 6 if juice_palm_mat is not None else 3
    add_ellipsoid(bm, (0.17 * s, 0.355 * s, 0.025 * s), (0.036 * s, 0.036 * s, 0.036 * s), 8, 6, r_hand_mat, deform, 5)

    # Head, eyes, hair, cap/bun
    add_ellipsoid(bm, (0.0, 0.74 * s, 0.0), (0.125 * s, 0.118 * s, 0.118 * s), 14, 10, 3, deform, 3)
    for ex in (-0.045 * s, 0.045 * s):
        add_ellipsoid(bm, (ex, 0.74 * s, 0.106 * s), (0.018 * s, 0.022 * s, 0.016 * s), 8, 6, 4, deform, 3)
    add_ellipsoid(bm, (0.0, 0.78 * s, -0.022 * s), (0.132 * s, 0.108 * s, 0.122 * s), 12, 8, 1, deform, 3)
    if has_bun:
        add_ellipsoid(bm, (0.0, 0.87 * s, -0.075 * s), (0.056 * s, 0.056 * s, 0.056 * s), 10, 6, 1, deform, 3)
    if has_cap:
        # Acorn/leaf cap readable cleanly from the rear at J/K
        add_ellipsoid(bm, (0.0, 0.845 * s, -0.012 * s), (0.146 * s, 0.074 * s, 0.142 * s), 12, 8, 2, deform, 3, tilt_x=0.12)
        add_tapered_limb(bm, (0.0, 0.90 * s, -0.02 * s), (0.0, 0.96 * s, -0.04 * s), 0.022 * s, 0.010 * s, 6, 2, deform, 3)

    # Wings
    add_wing_blade(bm, (-0.035 * s, 0.56 * s, -0.07 * s), -1.0, 0.20 * s, 0.11 * s, 0.08 * s, 5, deform, 8)
    add_wing_blade(bm, (0.035 * s, 0.56 * s, -0.07 * s), 1.0, 0.20 * s, 0.11 * s, 0.08 * s, 5, deform, 9)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True

    for clip_name, (length, keys) in clips.items():
        create_nla_clip(arm_obj, clip_name, length, keys)
    say(f"Built {slug}: {sum(len(p.vertices) - 2 for p in mesh.polygons)} tris, {len(clips)} clips")


def build_bumblebee(mats: dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    bones = [
        ("root", None, (0.0, 0.0, 0.0), (0.0, 0.14, 0.0)),
        ("body", "root", (0.0, 0.16, 0.0), (0.0, 0.28, 0.0)),
        ("abdomen", "body", (0.0, 0.15, -0.06), (0.0, 0.12, -0.22)),
        ("head", "body", (0.0, 0.18, 0.08), (0.0, 0.20, 0.18)),
        ("wing_l", "body", (-0.04, 0.24, 0.01), (-0.22, 0.30, -0.04)),
        ("wing_r", "body", (0.04, 0.24, 0.01), (0.22, 0.30, -0.04)),
        ("legs_all", "body", (0.0, 0.12, 0.0), (0.0, 0.02, 0.0)),
    ]
    arm_obj, _ = make_armature("Arm_bumblebee", bones, col)
    mesh = bpy.data.meshes.new("SKM_bumblebee_Mesh")
    mesh_obj = bpy.data.objects.new("SKM_bumblebee", mesh)
    col.objects.link(mesh_obj)
    for b_name, _, _, _ in bones:
        mesh_obj.vertex_groups.new(name=b_name)
    mesh_obj.parent = arm_obj
    mesh_obj.modifiers.new("Armature", "ARMATURE").object = arm_obj

    for m in [mats["bee_gold"], mats["bee_dark"], mats["pollen_cuff"], mats["wing_blur"], mats["eye"]]:
        mesh.materials.append(m)

    bm = bmesh.new()
    deform = bm.verts.layers.deform.verify()
    # Thorax (gold + dark collar) & Head + Eyes
    add_ellipsoid(bm, (0.0, 0.17, 0.01), (0.088, 0.085, 0.092), 12, 8, 1, deform, 1)
    add_ellipsoid(bm, (0.0, 0.185, 0.045), (0.082, 0.076, 0.055), 10, 8, 0, deform, 1)
    add_ellipsoid(bm, (0.0, 0.17, 0.12), (0.062, 0.058, 0.060), 10, 8, 1, deform, 3)
    for ex in (-0.036, 0.036):
        add_ellipsoid(bm, (ex, 0.18, 0.165), (0.016, 0.018, 0.015), 8, 6, 4, deform, 3)

    # Plump striped abdomen (golden + dark alternating rings)
    add_ellipsoid(bm, (0.0, 0.155, -0.11), (0.106, 0.098, 0.115), 12, 8, 0, deform, 2)
    add_ellipsoid(bm, (0.0, 0.148, -0.155), (0.098, 0.090, 0.055), 12, 6, 1, deform, 2)
    add_ellipsoid(bm, (0.0, 0.140, -0.198), (0.072, 0.068, 0.052), 10, 6, 0, deform, 2)

    # Six planted legs + cream pollen cuffs on rear pair
    leg_z = (0.05, 0.0, -0.055)
    for k, lz in enumerate(leg_z):
        for sx in (-1.0, 1.0):
            knee = (sx * 0.105, 0.09, lz - 0.01)
            foot = (sx * 0.118, 0.008, lz - 0.02)
            add_tapered_limb(bm, (sx * 0.058, 0.125, lz), knee, 0.014, 0.011, 6, 1, deform, 6)
            add_tapered_limb(bm, knee, foot, 0.011, 0.009, 6, 1, deform, 6)
            if k == 2:
                add_ellipsoid(bm, (sx * 0.108, 0.065, lz - 0.015), (0.025, 0.026, 0.024), 8, 6, 2, deform, 6)

    # Translucent blurred wing blades (no high-frequency alpha cutout to avoid flicker)
    add_wing_blade(bm, (-0.036, 0.245, 0.01), -1.0, 0.23, 0.11, 0.06, 3, deform, 4)
    add_wing_blade(bm, (0.036, 0.245, 0.01), 1.0, 0.23, 0.11, 0.06, 3, deform, 5)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True

    clips = {
        "Hover": (16, [
            (1, {"body": ((0, 0, 0), (0, 0.02, 0)), "abdomen": ((-6, 0, 0), None), "wing_l": ((0, 0, 22), None), "wing_r": ((0, 0, -22), None)}),
            (5, {"body": ((2, 0, 0), (0, 0.035, 0)), "abdomen": ((-10, 0, 0), None), "wing_l": ((0, 0, -18), None), "wing_r": ((0, 0, 18), None)}),
            (9, {"body": ((0, 0, 0), (0, 0.02, 0)), "abdomen": ((-6, 0, 0), None), "wing_l": ((0, 0, 24), None), "wing_r": ((0, 0, -24), None)}),
            (13, {"body": ((-2, 0, 0), (0, 0.032, 0)), "abdomen": ((-8, 0, 0), None), "wing_l": ((0, 0, -16), None), "wing_r": ((0, 0, 16), None)}),
            (16, {"body": ((0, 0, 0), (0, 0.02, 0)), "abdomen": ((-6, 0, 0), None), "wing_l": ((0, 0, 22), None), "wing_r": ((0, 0, -22), None)}),
        ]),
        "Land": (24, [
            (1, {"body": ((12, 0, 0), (0, 0.08, -0.04)), "wing_l": ((0, 0, 24), None), "wing_r": ((0, 0, -24), None), "legs_all": ((12, 0, 0), None)}),
            (14, {"body": ((-8, 0, 0), (0, 0.01, 0.0)), "abdomen": ((-14, 0, 0), None), "wing_l": ((0, 0, 6), None), "wing_r": ((0, 0, -6), None), "legs_all": ((-6, 0, 0), None)}),
            (24, {"body": ((0, 0, 0), (0, 0.0, 0.0)), "abdomen": ((-6, 0, 0), None), "wing_l": ((-12, 18, -6), None), "wing_r": ((-12, -18, 6), None), "legs_all": ((0, 0, 0), None)}),
        ]),
        "Settle": (30, [
            (1, {"body": ((0, 0, 0), None), "abdomen": ((-6, 0, 0), None), "wing_l": ((-12, 18, -6), None), "wing_r": ((-12, -18, 6), None)}),
            (15, {"body": ((5, 6, 0), None), "abdomen": ((-12, 0, 0), None), "head": ((10, -8, 0), None), "wing_l": ((-14, 22, -8), None), "wing_r": ((-14, -22, 8), None)}),
            (30, {"body": ((0, 0, 0), None), "abdomen": ((-6, 0, 0), None), "head": ((0, 0, 0), None), "wing_l": ((-12, 18, -6), None), "wing_r": ((-12, -18, 6), None)}),
        ]),
        "Brush": (28, [
            (1, {"body": ((0, 0, 0), (0, 0, 0)), "wing_l": ((0, 0, 14), None), "wing_r": ((0, 0, -14), None)}),
            (10, {"body": ((10, 14, 6), (0, 0.02, 0.03)), "abdomen": ((-12, -8, 0), None), "wing_l": ((0, 0, -14), None), "wing_r": ((0, 0, 14), None)}),
            (20, {"body": ((-6, -12, -6), (0, 0.01, -0.02)), "abdomen": ((4, 8, 0), None), "wing_l": ((0, 0, 16), None), "wing_r": ((0, 0, -16), None)}),
            (28, {"body": ((0, 0, 0), (0, 0, 0)), "wing_l": ((0, 0, 14), None), "wing_r": ((0, 0, -14), None)}),
        ]),
        "PushOff": (20, [
            (1, {"body": ((0, 0, 0), (0, 0, 0)), "wing_l": ((-10, 16, -6), None), "wing_r": ((-10, -16, 6), None)}),
            (8, {"body": ((14, 0, 0), (0, -0.015, 0)), "legs_all": ((-12, 0, 0), None), "wing_l": ((0, 0, 26), None), "wing_r": ((0, 0, -26), None)}),
            (20, {"body": ((-10, 0, 0), (0, 0.09, 0.04)), "legs_all": ((14, 0, 0), None), "wing_l": ((0, 0, -20), None), "wing_r": ((0, 0, 20), None)}),
        ]),
    }
    for cname, (length, keys) in clips.items():
        create_nla_clip(arm_obj, cname, length, keys)
    say(f"Built bumblebee: {sum(len(p.vertices) - 2 for p in mesh.polygons)} tris, {len(clips)} clips")


def build_dew_spider(mats: dict[str, bpy.types.Material], col: bpy.types.Collection) -> None:
    bones = [
        ("root", None, (0.0, 0.0, 0.0), (0.0, 0.12, 0.0)),
        ("body", "root", (0.0, 0.09, 0.0), (0.0, 0.18, 0.0)),
        ("abdomen", "body", (0.0, 0.10, -0.04), (0.0, 0.12, -0.18)),
        ("front_leg_l", "body", (-0.04, 0.09, 0.05), (-0.08, 0.03, 0.17)),
        ("front_leg_r", "body", (0.04, 0.09, 0.05), (0.08, 0.03, 0.17)),
        ("brace_legs", "body", (0.0, 0.07, -0.02), (0.0, 0.01, -0.02)),
    ]
    arm_obj, _ = make_armature("Arm_dew_spider", bones, col)
    mesh = bpy.data.meshes.new("SKM_dew_spider_Mesh")
    mesh_obj = bpy.data.objects.new("SKM_dew_spider", mesh)
    col.objects.link(mesh_obj)
    for b_name, _, _, _ in bones:
        mesh_obj.vertex_groups.new(name=b_name)
    mesh_obj.parent = arm_obj
    mesh_obj.modifiers.new("Armature", "ARMATURE").object = arm_obj

    for m in [mats["spider_brown"], mats["spider_caramel"], mats["eye"]]:
        mesh.materials.append(m)

    bm = bmesh.new()
    deform = bm.verts.layers.deform.verify()
    # Low soft abdomen & cephalothorax
    add_ellipsoid(bm, (0.0, 0.115, -0.095), (0.082, 0.068, 0.092), 12, 8, 0, deform, 2)
    add_ellipsoid(bm, (0.0, 0.155, -0.095), (0.052, 0.032, 0.060), 10, 6, 1, deform, 2)
    add_ellipsoid(bm, (0.0, 0.095, 0.025), (0.052, 0.045, 0.055), 10, 8, 0, deform, 1)
    for ex in (-0.020, 0.020):
        add_ellipsoid(bm, (ex, 0.110, 0.074), (0.010, 0.010, 0.010), 6, 6, 2, deform, 1)

    # 2 deliberate front dew legs + 6 braced ground legs (8 total)
    for b_idx, sx in ((3, -1.0), (4, 1.0)):
        knee = (sx * 0.09, 0.14, 0.10)
        tip = (sx * 0.065, 0.010, 0.175)
        add_tapered_limb(bm, (sx * 0.038, 0.092, 0.055), knee, 0.013, 0.010, 6, 0, deform, b_idx)
        add_tapered_limb(bm, knee, tip, 0.010, 0.008, 6, 1, deform, b_idx)

    for lz, out_w in ((0.015, 0.18), (-0.025, 0.20), (-0.068, 0.17)):
        for sx in (-1.0, 1.0):
            knee = (sx * (out_w * 0.70), 0.13, lz - 0.01)
            foot = (sx * out_w, 0.008, lz - 0.03)
            add_tapered_limb(bm, (sx * 0.042, 0.088, lz), knee, 0.013, 0.010, 6, 0, deform, 5)
            add_tapered_limb(bm, knee, foot, 0.010, 0.008, 6, 0, deform, 5)

    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bmesh.ops.triangulate(bm, faces=bm.faces[:])
    bm.to_mesh(mesh)
    bm.free()
    for poly in mesh.polygons:
        poly.use_smooth = True

    clips = {
        "Idle": (40, [
            (1, {"body": ((0, 0, 0), None), "abdomen": ((0, 0, 0), None)}),
            (20, {"body": ((3, 0, 0), (0, -0.006, 0)), "abdomen": ((-4, 0, 0), None), "front_leg_l": ((-6, 0, 0), None)}),
            (40, {"body": ((0, 0, 0), None), "abdomen": ((0, 0, 0), None)}),
        ]),
        "DrawThread": (44, [
            (1, {"body": ((0, 0, 0), None), "front_leg_l": ((0, 0, 0), None), "front_leg_r": ((0, 0, 0), None)}),
            (16, {"body": ((6, 0, 0), None), "front_leg_l": ((-28, 12, 0), None), "front_leg_r": ((-24, -12, 0), None), "abdomen": ((5, 0, 0), None)}),
            (32, {"body": ((-6, 0, 0), (0, 0, 0.02)), "front_leg_l": ((-12, -8, 0), None), "front_leg_r": ((-14, 8, 0), None)}),
            (44, {"body": ((0, 0, 0), None), "front_leg_l": ((0, 0, 0), None), "front_leg_r": ((0, 0, 0), None)}),
        ]),
        "Release": (36, [
            (1, {"body": ((4, 0, 0), None), "front_leg_l": ((-20, 6, 0), None), "front_leg_r": ((-20, -6, 0), None)}),
            (14, {"body": ((12, 0, 0), (0, 0, 0.025)), "front_leg_l": ((-36, -10, 0), None), "front_leg_r": ((-36, 10, 0), None), "abdomen": ((-8, 0, 0), None)}),
            (36, {"body": ((0, 0, 0), None), "front_leg_l": ((0, 0, 0), None), "front_leg_r": ((0, 0, 0), None)}),
        ]),
        "Turn": (32, [
            (1, {"body": ((0, 0, 0), None), "abdomen": ((0, 0, 0), None)}),
            (16, {"body": ((0, 18, 0), None), "abdomen": ((0, -14, 0), None), "front_leg_l": ((-10, 10, 0), None)}),
            (32, {"body": ((0, 0, 0), None), "abdomen": ((0, 0, 0), None)}),
        ]),
    }
    for cname, (length, keys) in clips.items():
        create_nla_clip(arm_obj, cname, length, keys)
    say(f"Built dew_spider: {sum(len(p.vertices) - 2 for p in mesh.polygons)} tris, {len(clips)} clips")


def main() -> None:
    ensure_textures()

    # 1. Fairies blend
    clear_scene()
    col_fairies = bpy.data.collections.new("CastFairies")
    bpy.context.scene.collection.children.link(col_fairies)

    m_skin = make_mat("MI_GroveFairy_Skin", (0.94, 0.79, 0.70, 1.0), 0.72)
    m_eye = make_mat("MI_GroveFairy_Eye", (0.12, 0.09, 0.08, 1.0), 0.35, spec=0.55)
    m_wing = make_mat("M_GroveFairy_Wings", (0.86, 0.94, 0.90, 0.65), 0.42, alpha=0.65)
    m_juice = make_mat("MI_GroveFairy_JuicePalm", (0.82, 0.16, 0.24, 1.0), 0.48)

    porter_clips = {
        "Idle": (40, [(1, {"spine": ((0, 0, 0), None)}), (20, {"spine": ((4, 0, 0), None), "wing_l": ((0, 12, 0), None), "wing_r": ((0, -12, 0), None)}), (40, {"spine": ((0, 0, 0), None)})]),
        "Brace": (30, [(1, {"pelvis": ((10, 0, 0), (0, -0.05, 0)), "spine": ((-14, 0, 0), None), "leg_l": ((-18, 0, 0), None), "leg_r": ((22, 0, 0), None), "arm_l": ((-45, 0, 12), None), "arm_r": ((-45, 0, -12), None)}), (15, {"pelvis": ((14, 0, 0), (0, -0.07, 0)), "spine": ((-18, 0, 0), None), "arm_l": ((-55, 0, 10), None), "arm_r": ((-55, 0, -10), None)}), (30, {"pelvis": ((10, 0, 0), (0, -0.05, 0)), "spine": ((-14, 0, 0), None), "leg_l": ((-18, 0, 0), None), "leg_r": ((22, 0, 0), None), "arm_l": ((-45, 0, 12), None), "arm_r": ((-45, 0, -12), None)})]),
        "Pull": (36, [(1, {"spine": ((-10, 0, 0), None), "arm_l": ((-55, 14, 0), None), "arm_r": ((-55, -14, 0), None)}), (18, {"spine": ((-26, 0, 0), (0, -0.04, -0.04)), "arm_l": ((-72, 10, 0), None), "arm_r": ((-72, -10, 0), None), "leg_l": ((-20, 0, 0), None)}), (36, {"spine": ((-10, 0, 0), None), "arm_l": ((-55, 14, 0), None), "arm_r": ((-55, -14, 0), None)})]),
        "Slip": (36, [(1, {"spine": ((-20, 0, 0), None), "arm_l": ((-65, 0, 0), None), "arm_r": ((-65, 0, 0), None)}), (16, {"pelvis": ((-24, 0, 0), (0, -0.18, -0.06)), "spine": ((22, 0, 0), None), "leg_l": ((-62, 0, 8), None), "leg_r": ((-58, 0, -8), None), "arm_l": ((-15, 0, 34), None), "arm_r": ((-15, 0, -34), None)}), (36, {"pelvis": ((-16, 0, 0), (0, -0.16, -0.05)), "spine": ((10, 0, 0), None), "leg_l": ((-56, 0, 6), None), "leg_r": ((-52, 0, -6), None), "arm_l": ((12, 0, 20), None), "arm_r": ((-28, 0, -14), None)})]),
        "Sit": (40, [(1, {"pelvis": ((0, 0, 0), (0, -0.16, 0)), "leg_l": ((-64, 0, 8), None), "leg_r": ((-64, 0, -8), None), "spine": ((8, 0, 0), None)}), (20, {"pelvis": ((0, 0, 0), (0, -0.16, 0)), "leg_l": ((-64, 0, 8), None), "leg_r": ((-64, 0, -8), None), "spine": ((12, 6, 0), None), "head": ((-8, 12, 0), None)}), (40, {"pelvis": ((0, 0, 0), (0, -0.16, 0)), "leg_l": ((-64, 0, 8), None), "leg_r": ((-64, 0, -8), None), "spine": ((8, 0, 0), None)})]),
        "Wave": (32, [(1, {"arm_l": ((-25, 0, 22), None), "arm_r": ((6, 0, -12), None), "head": ((-6, 10, 0), None)}), (12, {"arm_l": ((-118, 0, 32), None), "arm_r": ((6, 0, -12), None), "head": ((-8, 16, 0), None)}), (22, {"arm_l": ((-92, 0, 12), None), "arm_r": ((6, 0, -12), None), "head": ((-8, 16, 0), None)}), (32, {"arm_l": ((-25, 0, 22), None), "arm_r": ((6, 0, -12), None), "head": ((-6, 10, 0), None)})]),
        "Carry": (32, [(1, {"spine": ((12, 0, 0), None), "arm_l": ((-58, 18, 0), None), "arm_r": ((-58, -18, 0), None), "leg_l": ((16, 0, 0), None), "leg_r": ((-16, 0, 0), None)}), (16, {"spine": ((14, 0, 0), None), "arm_l": ((-62, 18, 0), None), "arm_r": ((-62, -18, 0), None), "leg_l": ((-18, 0, 0), None), "leg_r": ((18, 0, 0), None)}), (32, {"spine": ((12, 0, 0), None), "arm_l": ((-58, 18, 0), None), "arm_r": ((-58, -18, 0), None), "leg_l": ((16, 0, 0), None), "leg_r": ((-16, 0, 0), None)})]),
        "CrowdTurn": (36, [(1, {"spine": ((0, -18, 0), None), "head": ((0, -24, 0), None), "arm_r": ((0, -24, -18), None)}), (18, {"spine": ((0, -34, 0), None), "head": ((0, -36, 0), None), "arm_r": ((18, -32, -26), None)}), (36, {"spine": ((0, -18, 0), None), "head": ((0, -24, 0), None), "arm_r": ((0, -24, -18), None)})]),
        "Walk": (24, [(1, {"leg_l": ((24, 0, 0), None), "leg_r": ((-24, 0, 0), None), "arm_l": ((-20, 0, 0), None), "arm_r": ((20, 0, 0), None)}), (12, {"leg_l": ((-24, 0, 0), None), "leg_r": ((24, 0, 0), None), "arm_l": ((20, 0, 0), None), "arm_r": ((-20, 0, 0), None)}), (24, {"leg_l": ((24, 0, 0), None), "leg_r": ((-24, 0, 0), None), "arm_l": ((-20, 0, 0), None), "arm_r": ((20, 0, 0), None)})]),
    }

    child_clips = {
        "Idle": (36, [(1, {"spine": ((0, 0, 0), None)}), (18, {"spine": ((6, 0, 0), None), "head": ((-4, 8, 0), None)}), (36, {"spine": ((0, 0, 0), None)})]),
        "Run": (18, [(1, {"spine": ((16, 0, 0), None), "leg_l": ((36, 0, 0), None), "leg_r": ((-36, 0, 0), None), "arm_l": ((-34, 0, 0), None), "arm_r": ((34, 0, 0), None)}), (9, {"spine": ((16, 0, 0), None), "leg_l": ((-36, 0, 0), None), "leg_r": ((36, 0, 0), None), "arm_l": ((34, 0, 0), None), "arm_r": ((-34, 0, 0), None)}), (18, {"spine": ((16, 0, 0), None), "leg_l": ((36, 0, 0), None), "leg_r": ((-36, 0, 0), None), "arm_l": ((-34, 0, 0), None), "arm_r": ((34, 0, 0), None)})]),
        "GlanceBack": (36, [(1, {"spine": ((0, 0, 0), None), "head": ((0, 0, 0), None)}), (16, {"spine": ((0, 26, 0), None), "head": ((-8, 52, 0), None), "arm_r": ((-32, 0, -18), None)}), (36, {"spine": ((0, 0, 0), None), "head": ((0, 0, 0), None)})]),
        "Shuffle": (30, [(1, {"pelvis": ((0, 0, 0), (0, -0.14, 0)), "leg_l": ((-62, 0, 6), None), "leg_r": ((-62, 0, -6), None)}), (15, {"pelvis": ((0, 0, 0), (-0.12, -0.14, 0)), "spine": ((0, 12, 8), None), "leg_l": ((-62, 0, 6), None), "leg_r": ((-62, 0, -6), None)}), (30, {"pelvis": ((0, 0, 0), (-0.12, -0.14, 0)), "leg_l": ((-62, 0, 6), None), "leg_r": ((-62, 0, -6), None)})]),
        "DoublePat": (32, [(1, {"pelvis": ((0, 0, 0), (0, -0.14, 0)), "leg_l": ((-62, 0, 6), None), "leg_r": ((-62, 0, -6), None), "arm_r": ((-32, 0, -24), None)}), (8, {"pelvis": ((0, 0, 0), (0, -0.14, 0)), "leg_l": ((-62, 0, 6), None), "leg_r": ((-62, 0, -6), None), "arm_r": ((8, 0, -32), None), "head": ((0, 22, 0), None)}), (16, {"pelvis": ((0, 0, 0), (0, -0.14, 0)), "leg_l": ((-62, 0, 6), None), "leg_r": ((-62, 0, -6), None), "arm_r": ((-30, 0, -24), None)}), (24, {"pelvis": ((0, 0, 0), (0, -0.14, 0)), "leg_l": ((-62, 0, 6), None), "leg_r": ((-62, 0, -6), None), "arm_r": ((8, 0, -32), None)}), (32, {"pelvis": ((0, 0, 0), (0, -0.14, 0)), "leg_l": ((-62, 0, 6), None), "leg_r": ((-62, 0, -6), None), "arm_r": ((-26, 0, -22), None)})]),
        "Sit": (40, [(1, {"pelvis": ((0, 0, 0), (0, -0.14, 0)), "spine": ((0, 0, 0), None), "leg_l": ((-62, 0, 6), None), "leg_r": ((-62, 0, -6), None)}), (20, {"pelvis": ((0, 0, 0), (0, -0.14, 0)), "leg_l": ((-62, 0, 6), None), "leg_r": ((-62, 0, -6), None), "spine": ((8, 10, 0), None), "head": ((-4, 12, 0), None)}), (40, {"pelvis": ((0, 0, 0), (0, -0.14, 0)), "spine": ((0, 0, 0), None), "head": ((0, 0, 0), None), "leg_l": ((-62, 0, 6), None), "leg_r": ((-62, 0, -6), None)})]),
        "Whisper": (36, [(1, {"spine": ((12, 16, 0), None), "head": ((8, 22, 0), None), "arm_l": ((-72, -18, 0), None)}), (18, {"spine": ((16, 20, 0), None), "head": ((10, 26, 0), None), "arm_l": ((-80, -22, 0), None)}), (36, {"spine": ((12, 16, 0), None), "head": ((8, 22, 0), None), "arm_l": ((-72, -18, 0), None)})]),
        "ReturnGreet": (36, [(1, {"arm_r": ((-20, 0, -16), None), "head": ((0, 0, 0), None)}), (16, {"arm_r": ((-125, 0, -28), None), "head": ((-8, 12, 0), None), "spine": ((6, 10, 0), None)}), (36, {"arm_r": ((-20, 0, -16), None), "head": ((0, 0, 0), None)})]),
    }

    carer_clips = {
        "Idle": (44, [(1, {"spine": ((8, 0, 0), None)}), (22, {"spine": ((12, 0, 0), None), "head": ((6, 4, 0), None)}), (44, {"spine": ((8, 0, 0), None)})]),
        "Turn": (36, [(1, {"spine": ((8, 0, 0), None)}), (18, {"spine": ((10, 24, 0), None), "head": ((4, 28, 0), None)}), (36, {"spine": ((8, 0, 0), None)})]),
        "Kneel": (40, [(1, {"pelvis": ((0, 0, 0), (0, -0.18, 0)), "spine": ((16, 0, 0), None), "leg_l": ((-45, 0, 0), None), "leg_r": ((52, 0, 0), None)}), (20, {"pelvis": ((0, 0, 0), (0, -0.19, 0)), "spine": ((20, 0, 0), None), "head": ((12, 0, 0), None), "leg_l": ((-45, 0, 0), None), "leg_r": ((52, 0, 0), None)}), (40, {"pelvis": ((0, 0, 0), (0, -0.18, 0)), "spine": ((16, 0, 0), None), "leg_l": ((-45, 0, 0), None), "leg_r": ((52, 0, 0), None)})]),
        "OfferFinger": (40, [(1, {"pelvis": ((0, 0, 0), (0, -0.18, 0)), "spine": ((16, 0, 0), None), "arm_r": ((-48, 0, -6), None)}), (20, {"pelvis": ((0, 0, 0), (0, -0.18, 0)), "spine": ((22, 0, 0), None), "head": ((10, 0, 0), None), "arm_r": ((-78, 8, -4), None)}), (40, {"pelvis": ((0, 0, 0), (0, -0.18, 0)), "spine": ((16, 0, 0), None), "arm_r": ((-48, 0, -6), None)})]),
        "SettleBreathing": (48, [(1, {"spine": ((10, 0, 0), None)}), (24, {"spine": ((15, 0, 0), (0, 0.01, 0)), "wing_l": ((0, 6, 0), None), "wing_r": ((0, -6, 0), None)}), (48, {"spine": ((10, 0, 0), None)})]),
    }

    newborn_clips = {
        "CurledRest": (40, [(1, {"pelvis": ((0, 0, 0), (0, -0.06, 0)), "spine": ((24, 0, 0), None), "head": ((18, 0, 0), None), "wing_l": ((0, 26, -12), None), "wing_r": ((0, -26, 12), None)}), (20, {"pelvis": ((0, 0, 0), (0, -0.06, 0)), "spine": ((28, 0, 0), None), "head": ((22, 4, 0), None), "wing_l": ((0, 28, -12), None), "wing_r": ((0, -28, 12), None)}), (40, {"pelvis": ((0, 0, 0), (0, -0.06, 0)), "spine": ((24, 0, 0), None), "head": ((18, 0, 0), None), "wing_l": ((0, 26, -12), None), "wing_r": ((0, -26, 12), None)})]),
        "WingCatch": (32, [(1, {"wing_l": ((0, 26, -12), None), "wing_r": ((0, -26, 12), None), "head": ((0, 0, 0), None)}), (16, {"wing_l": ((0, 8, 10), None), "wing_r": ((0, -28, 12), None), "head": ((-8, -42, -8), None), "spine": ((0, -18, 0), None)}), (32, {"wing_l": ((0, 22, -8), None), "wing_r": ((0, -26, 12), None), "head": ((0, -24, 0), None)})]),
        "WingRelease": (32, [(1, {"wing_l": ((0, 20, -6), None), "wing_r": ((0, -20, 6), None)}), (16, {"wing_l": ((0, -18, 22), None), "wing_r": ((0, 18, -22), None), "spine": ((-6, 0, 0), None)}), (32, {"wing_l": ((0, 4, 8), None), "wing_r": ((0, -4, -8), None)})]),
        "Reach": (36, [(1, {"arm_l": ((-20, 0, 0), None), "head": ((0, 0, 0), None)}), (18, {"spine": ((14, 0, 0), None), "head": ((-10, 0, 0), None), "arm_l": ((-86, -10, 0), None), "arm_r": ((-42, 10, 0), None)}), (36, {"arm_l": ((-20, 0, 0), None), "head": ((0, 0, 0), None)})]),
        "QuietRepeat": (44, [(1, {"wing_l": ((0, 8, 8), None), "head": ((0, 0, 0), None)}), (22, {"wing_l": ((0, -8, 16), None), "head": ((-6, -24, 0), None)}), (44, {"wing_l": ((0, 8, 8), None), "head": ((0, 0, 0), None)})]),
    }

    build_fairy_character(
        "carrier_a", 0.88, 0.068,
        make_mat("MI_CarrierA_Tunic", (0.30, 0.45, 0.27, 1.0), 0.80),
        make_mat("MI_CarrierA_Hair", (0.37, 0.23, 0.15, 1.0), 0.78),
        make_mat("MI_CarrierA_Boot", (0.28, 0.20, 0.14, 1.0), 0.82),
        m_skin, m_eye, m_wing, m_juice,
        has_cap=False, has_shawl=False, has_bun=True,
        clips=porter_clips, collection=col_fairies,
    )
    build_fairy_character(
        "carrier_b", 0.90, 0.060,
        make_mat("MI_CarrierB_Tunic", (0.81, 0.53, 0.23, 1.0), 0.78),
        make_mat("MI_CarrierB_Hair", (0.29, 0.17, 0.11, 1.0), 0.78),
        make_mat("MI_CarrierB_Kerchief", (0.44, 0.57, 0.31, 1.0), 0.80),
        m_skin, m_eye, m_wing, None,
        has_cap=False, has_shawl=False, has_bun=False,
        clips=porter_clips, collection=col_fairies,
    )
    build_fairy_character(
        "local_child", 0.68, 0.072,
        make_mat("MI_Child_Tunic", (0.45, 0.67, 0.60, 1.0), 0.78),
        make_mat("MI_Child_Hair", (0.42, 0.27, 0.18, 1.0), 0.78),
        make_mat("MI_Child_Cap", (0.43, 0.62, 0.29, 1.0), 0.80),
        m_skin, m_eye, m_wing, None,
        has_cap=True, has_shawl=False, has_bun=False,
        clips=child_clips, collection=col_fairies,
    )
    build_fairy_character(
        "carer", 0.92, 0.064,
        make_mat("MI_Carer_Tunic", (0.48, 0.58, 0.44, 1.0), 0.80),
        make_mat("MI_Carer_Hair", (0.58, 0.54, 0.46, 1.0), 0.78),
        make_mat("MI_Carer_Shawl", (0.87, 0.89, 0.80, 1.0), 0.82),
        m_skin, m_eye, m_wing, None,
        has_cap=False, has_shawl=True, has_bun=True,
        clips=carer_clips, collection=col_fairies,
    )
    build_fairy_character(
        "newborn", 0.44, 0.068,
        make_mat("MI_Newborn_Tunic", (0.95, 0.92, 0.84, 1.0), 0.80),
        make_mat("MI_Newborn_Hair", (0.76, 0.68, 0.54, 1.0), 0.76),
        make_mat("MI_Newborn_Sash", (0.86, 0.80, 0.68, 1.0), 0.78),
        m_skin, m_eye, m_wing, None,
        has_cap=False, has_shawl=False, has_bun=False,
        clips=newborn_clips, collection=col_fairies,
    )

    fairies_path = HERE / "GroveCast-Fairies.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(fairies_path))
    say(f"Saved {fairies_path}")

    # 2. Critters blend
    clear_scene()
    col_critters = bpy.data.collections.new("CastCritters")
    bpy.context.scene.collection.children.link(col_critters)
    critter_mats = {
        "bee_gold": make_mat("MI_Bee_Gold", (0.94, 0.71, 0.20, 1.0), 0.78),
        "bee_dark": make_mat("MI_Bee_Dark", (0.17, 0.14, 0.12, 1.0), 0.76),
        "pollen_cuff": make_mat("MI_Bee_PollenCuff", (0.96, 0.91, 0.68, 1.0), 0.84),
        "wing_blur": make_mat("M_Bee_WingBlur", (0.90, 0.94, 0.98, 0.58), 0.35, alpha=0.58),
        "eye": make_mat("MI_Critter_Eye", (0.10, 0.09, 0.09, 1.0), 0.25, spec=0.65),
        "spider_brown": make_mat("MI_Spider_Brown", (0.42, 0.32, 0.26, 1.0), 0.72),
        "spider_caramel": make_mat("MI_Spider_Caramel", (0.64, 0.50, 0.38, 1.0), 0.74),
    }
    build_bumblebee(critter_mats, col_critters)
    build_dew_spider(critter_mats, col_critters)

    critters_path = HERE / "GroveCast-Critters.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(critters_path))
    say(f"Saved {critters_path}")


if __name__ == "__main__":
    main()
