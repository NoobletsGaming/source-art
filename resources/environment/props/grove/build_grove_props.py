"""Generate Handmade Grove Props textures and Blender 5.3 master for First Steps Grove (SET01-07).

Run headless with Blender 5.3:
  /Applications/Blender.app/Contents/MacOS/Blender --background --python-exit-code 1 \
    --python resources/environment/props/grove/build_grove_props.py
"""

import math
from pathlib import Path
import bmesh
import bpy
import numpy as np
from mathutils import Vector

OUT = Path(__file__).resolve().parent
TEX = OUT / "Textures"
TEX.mkdir(parents=True, exist_ok=True)


def g2b(gx: float, gy: float, gz: float) -> Vector:
    return Vector((gx, -gz, gy))


def v_g2b(v: Vector) -> Vector:
    return Vector((v.x, -v.z, v.y))


def _tile_noise(xx: np.ndarray, yy: np.ndarray, seed: int, nx: int, ny: int) -> np.ndarray:
    rng = np.random.default_rng(seed)
    grid = rng.random((ny, nx)).astype("float32")
    x = xx * nx
    y = yy * ny
    ix = x.astype(int)
    iy = y.astype(int)
    tx = x - ix
    ty = y - iy
    tx = tx * tx * (3.0 - 2.0 * tx)
    ty = ty * ty * (3.0 - 2.0 * ty)
    c00 = grid[iy % ny, ix % nx]
    c10 = grid[iy % ny, (ix + 1) % nx]
    c01 = grid[(iy + 1) % ny, ix % nx]
    c11 = grid[(iy + 1) % ny, (ix + 1) % nx]
    return (c00 * (1.0 - tx) + c10 * tx) * (1.0 - ty) + (c01 * (1.0 - tx) + c11 * tx) * ty


def _save_texture(name: str, pixels: np.ndarray, is_data: bool, size: int = 512) -> bpy.types.Image:
    filepath = TEX / f"{name}.png"
    image = bpy.data.images.new(name, width=size, height=size, alpha=False, float_buffer=False)
    image.colorspace_settings.name = "Non-Color" if is_data else "sRGB"
    color = np.clip(pixels, 0.0, 1.0).astype("float32")
    rgba = np.empty((size, size, 4), dtype="float32")
    rgba[:, :, :3] = color
    rgba[:, :, 3] = 1.0
    image.pixels.foreach_set(rgba.ravel())
    image.filepath_raw = str(filepath)
    image.file_format = "PNG"
    image.save()
    bpy.data.images.remove(image)
    loaded = bpy.data.images.load(str(filepath))
    loaded.colorspace_settings.name = "Non-Color" if is_data else "sRGB"
    return loaded


def _height_to_normal_gl(height: np.ndarray, strength: float) -> np.ndarray:
    du = (np.roll(height, -1, axis=1) - np.roll(height, 1, axis=1)) * strength
    dv = (np.roll(height, -1, axis=0) - np.roll(height, 1, axis=0)) * strength
    normal = np.stack([-du, -dv, np.ones_like(du)], axis=2)
    normal /= np.linalg.norm(normal, axis=2)[:, :, None]
    return normal * 0.5 + 0.5


def generate_textures(size: int = 512) -> dict[str, list[bpy.types.Image]]:
    yy, xx = np.mgrid[0:size, 0:size] / float(size)
    n_low = _tile_noise(xx, yy, 701, 8, 8)
    n_mid = _tile_noise(xx, yy, 702, 24, 24)
    n_fine = _tile_noise(xx, yy, 703, 72, 72)

    # 1. Warm carved wood & acorn-cup scales (M_GrovePropsWood)
    grain = 0.5 + 0.5 * np.cos(2.0 * math.pi * (xx * 20.0 + 0.14 * np.sin(2.0 * math.pi * yy)))
    wood_h = np.clip(0.45 * grain + 0.35 * n_mid + 0.20 * n_low, 0.0, 1.0)
    wood_dark = np.array([0.36, 0.24, 0.15])
    wood_warm = np.array([0.66, 0.49, 0.32])
    wood_alb = wood_dark[None, None, :] * (1.0 - wood_h[:, :, None]) + wood_warm[None, None, :] * wood_h[:, :, None]
    wood_nrm = _height_to_normal_gl(wood_h, 3.6)
    wood_rgh = np.clip(0.74 + 0.16 * (1.0 - wood_h), 0.68, 0.94)

    # 2. Plant-fibre basket & sling weave (M_GrovePropsWeave)
    wx = np.cos(2.0 * math.pi * xx * 18.0)
    wy = np.cos(2.0 * math.pi * yy * 18.0)
    checker = ((np.floor(xx * 18.0) + np.floor(yy * 18.0)) % 2.0)
    weave_h = np.clip(0.50 + 0.28 * (wx * (checker - 0.5) * 2.0 + wy * (0.5 - checker) * 2.0) + 0.14 * (n_fine - 0.5), 0.0, 1.0)
    w_dark = np.array([0.48, 0.37, 0.21])
    w_light = np.array([0.78, 0.65, 0.40])
    weave_alb = w_dark[None, None, :] * (1.0 - weave_h[:, :, None]) + w_light[None, None, :] * weave_h[:, :, None]
    weave_nrm = _height_to_normal_gl(weave_h, 3.8)
    weave_rgh = np.clip(0.84 + 0.10 * (1.0 - weave_h), 0.78, 0.96)

    # 3. Hand-knit fairy wool (M_GrovePropsKnit)
    stitch = 0.5 + 0.5 * np.cos(2.0 * math.pi * xx * 24.0) * np.cos(2.0 * math.pi * yy * 16.0)
    stripe = 0.5 + 0.5 * np.cos(2.0 * math.pi * yy * 5.0)
    knit_h = np.clip(0.55 * stitch + 0.30 * n_fine + 0.15 * n_low, 0.0, 1.0)
    k_cream = np.array([0.89, 0.84, 0.74])
    k_berry = np.array([0.75, 0.36, 0.29])
    k_base = k_cream[None, None, :] * (1.0 - 0.65 * stripe[:, :, None]) + k_berry[None, None, :] * (0.65 * stripe[:, :, None])
    knit_alb = k_base * (0.78 + 0.26 * stitch[:, :, None])
    knit_nrm = _height_to_normal_gl(knit_h, 3.2)
    knit_rgh = np.clip(0.90 + 0.07 * (1.0 - stitch), 0.86, 0.98)

    def pack(prefix: str, alb, nrm, rgh):
        return [
            _save_texture(f"{prefix}_BaseColor", alb, False, size),
            _save_texture(f"{prefix}_NormalGL", nrm, True, size),
            _save_texture(f"{prefix}_Roughness", np.repeat(rgh[:, :, None], 3, axis=2), True, size),
        ]

    return {
        "M_GrovePropsWood": pack("T_GrovePropsWood", wood_alb, wood_nrm, wood_rgh),
        "M_GrovePropsWeave": pack("T_GrovePropsWeave", weave_alb, weave_nrm, weave_rgh),
        "M_GrovePropsKnit": pack("T_GrovePropsKnit", knit_alb, knit_nrm, knit_rgh),
    }


def make_pbr_material(name: str, maps: list[bpy.types.Image], normal_strength: float = 0.68) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    shader = nodes.get("Principled BSDF")
    shader.inputs["Specular IOR Level"].default_value = 0.24
    tc = nodes.new("ShaderNodeTexCoord")
    img_alb, img_nrm, img_rgh = maps
    for img, slot, y_off in [(img_alb, "Base Color", 220), (img_nrm, "Normal", -20), (img_rgh, "Roughness", -260)]:
        tn = nodes.new("ShaderNodeTexImage")
        tn.image = img
        tn.location = (-460, y_off)
        links.new(tc.outputs["UV"], tn.inputs["Vector"])
        if slot == "Normal":
            nm = nodes.new("ShaderNodeNormalMap")
            nm.inputs["Strength"].default_value = normal_strength
            links.new(tn.outputs["Color"], nm.inputs["Color"])
            links.new(nm.outputs["Normal"], shader.inputs["Normal"])
        else:
            links.new(tn.outputs["Color"], shader.inputs[slot])
    return mat


def make_flat_material(name: str, rgba: tuple[float, float, float, float], roughness: float = 0.80, spec: float = 0.22) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = rgba
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Specular IOR Level"].default_value = spec
    return mat


def finalize_mesh(bm: bmesh.types.BMesh, name: str, collection: bpy.types.Collection,
                  material: bpy.types.Material | None = None, smooth: bool = True) -> bpy.types.Object:
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    mesh = bpy.data.meshes.new(name + "_Mesh")
    bm.to_mesh(mesh)
    bm.free()
    if smooth:
        for poly in mesh.polygons:
            poly.use_smooth = True
    if material is not None:
        mesh.materials.append(material)
    obj = bpy.data.objects.new(name, mesh)
    collection.objects.link(obj)
    return obj


def add_socket(collection: bpy.types.Collection, name: str, godot_pos: Vector) -> bpy.types.Object:
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_type = "PLAIN_AXES"
    empty.empty_display_size = 0.10
    empty.location = v_g2b(godot_pos)
    collection.objects.link(empty)
    return empty


def build_tube(name: str, rings: list[tuple[Vector, float, int]], col: bpy.types.Collection, mat: bpy.types.Material | None, uv_scale: float = 2.0) -> bpy.types.Object:
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    segs = rings[0][2]
    ring_verts = []
    prev_side = None
    cum_v = 0.0
    v_coords = []
    for i, (c_g, rad, _s) in enumerate(rings):
        if i > 0:
            cum_v += (c_g - rings[i - 1][0]).length * uv_scale
        v_coords.append(cum_v)
        tan = (rings[1][0] - c_g).normalized() if i == 0 else ((c_g - rings[-2][0]).normalized() if i == len(rings) - 1 else (rings[i + 1][0] - rings[i - 1][0]).normalized())
        if prev_side is None:
            ref = Vector((0.0, 0.0, 1.0)) if abs(tan.y) > 0.75 else Vector((0.0, 1.0, 0.0))
            side = tan.cross(ref).normalized()
        else:
            proj = prev_side - tan * prev_side.dot(tan)
            side = proj.normalized() if proj.length_squared > 1e-6 else prev_side
        up = side.cross(tan).normalized()
        prev_side = side
        ring = []
        for s in range(segs):
            a = 2.0 * math.pi * (s / float(segs))
            ring.append(bm.verts.new(v_g2b(c_g + side * (math.cos(a) * rad) + up * (math.sin(a) * rad))))
        ring_verts.append(ring)
    for i in range(len(ring_verts) - 1):
        r0, r1 = ring_verts[i], ring_verts[i + 1]
        v0, v1 = v_coords[i], v_coords[i + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            f = bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
            for lp, uv in zip(f.loops, [(s / segs, v0), ((s + 1) / segs, v0), ((s + 1) / segs, v1), (s / segs, v1)]):
                lp[uv_layer].uv = uv
    c0, c1 = bm.verts.new(v_g2b(rings[0][0])), bm.verts.new(v_g2b(rings[-1][0]))
    for s in range(segs):
        sn = (s + 1) % segs
        f0 = bm.faces.new((c0, ring_verts[0][sn], ring_verts[0][s]))
        f1 = bm.faces.new((c1, ring_verts[-1][s], ring_verts[-1][sn]))
        for f_e in (f0, f1):
            for lp in f_e.loops:
                lp[uv_layer].uv = (0.5, 0.5)
    return finalize_mesh(bm, name, col, mat, smooth=True)


def build_bowl_vessel(
    name: str,
    outer_r: float,
    height: float,
    wall: float,
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    chipped: bool = False,
    roll_side: bool = False,
) -> bpy.types.Object:
    """Build a solid hollowed cup with visible lip thickness (and optional chip or side rest)."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    segs = 18
    # 5 profile points from bottom outer center -> outer rim -> inner rim -> inner base
    profile = [
        (outer_r * 0.42, 0.00),
        (outer_r * 0.88, height * 0.38),
        (outer_r, height),
        (outer_r - wall, height),
        (max(0.02, outer_r * 0.72 - wall), height * 0.36),
        (outer_r * 0.32, wall),
    ]
    rings = []
    for r_idx, (rad, y_val) in enumerate(profile):
        ring = []
        for s in range(segs):
            ang = 2.0 * math.pi * (s / float(segs))
            yv = y_val
            if chipped and r_idx in (2, 3) and s in (2, 3):
                yv -= height * 0.24
            gx = math.cos(ang) * rad
            gz = math.sin(ang) * rad
            gy = yv
            if roll_side:
                # Tip onto side so resting lip & bottom sit flush on y=0
                ny = gz + outer_r * 0.94
                nz = gy - height * 0.45
                gy, gz = max(0.0, ny), nz
            ring.append(bm.verts.new(g2b(gx, gy, gz)))
        rings.append(ring)
    for r in range(len(rings) - 1):
        r0, r1 = rings[r], rings[r + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            f = bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
            for lp in f.loops:
                lp[uv_layer].uv = (s / float(segs), r / float(len(rings)))
    c_bot = bm.verts.new(g2b(0.0, 0.0 if not roll_side else outer_r * 0.94, 0.0 if not roll_side else -height * 0.45))
    c_in = bm.verts.new(g2b(0.0, wall if not roll_side else outer_r * 0.94, 0.0 if not roll_side else wall - height * 0.45))
    for s in range(segs):
        sn = (s + 1) % segs
        f0 = bm.faces.new((c_bot, rings[0][sn], rings[0][s]))
        f1 = bm.faces.new((c_in, rings[-1][s], rings[-1][sn]))
        for f_e in (f0, f1):
            for lp in f_e.loops:
                lp[uv_layer].uv = (0.5, 0.5)
    return finalize_mesh(bm, name, col, mat, smooth=True)


def build_all() -> None:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    cols = {}
    for cname in ("Render", "Collision", "Sockets", "Reference_Chibi_H"):
        c = bpy.data.collections.new(cname)
        scene.collection.children.link(c)
        cols[cname] = c
    cols["Reference_Chibi_H"].hide_render = True

    maps = generate_textures(512)
    mat_wood = make_pbr_material("M_GrovePropsWood", maps["M_GrovePropsWood"], normal_strength=0.68)
    mat_weave = make_pbr_material("M_GrovePropsWeave", maps["M_GrovePropsWeave"], normal_strength=0.72)
    mat_knit = make_pbr_material("M_GrovePropsKnit", maps["M_GrovePropsKnit"], normal_strength=0.60)
    mat_knit_alt = make_flat_material("M_GrovePropsKnitSage", (0.48, 0.58, 0.42, 1.0), roughness=0.92)
    mat_wet = make_flat_material("M_GrovePropsWetMark", (0.20, 0.14, 0.10, 1.0), roughness=0.14, spec=0.52)
    mat_silk = make_flat_material("M_GrovePropsSilk", (0.76, 0.80, 0.78, 1.0), roughness=0.42, spec=0.32)
    mat_dew = make_flat_material("M_GrovePropsDew", (0.76, 0.90, 0.94, 1.0), roughness=0.06, spec=0.62)
    mat_ref = make_flat_material("M_ReferenceChibi", (0.85, 0.55, 0.35, 1.0), roughness=0.70)

    # Chibi H=1.20m gauge
    ref_bm = bmesh.new()
    bmesh.ops.create_cone(ref_bm, cap_ends=True, cap_tris=False, segments=14, radius1=0.28, radius2=0.24, depth=1.20)
    bmesh.ops.translate(ref_bm, verts=ref_bm.verts[:], vec=Vector((0.0, 0.0, 0.60)))
    finalize_mesh(ref_bm, "Chibi_H_1_20m", cols["Reference_Chibi_H"], mat_ref, smooth=True)

    # SET01: Thumb-sized acorn vessels (~0.18m dia) at G/K
    build_bowl_vessel("SM_SET01_AcornCupUpright", 0.095, 0.115, 0.016, cols["Render"], mat_wood, chipped=False, roll_side=False)
    build_bowl_vessel("SM_SET01_AcornCupChipped", 0.090, 0.110, 0.016, cols["Render"], mat_wood, chipped=True, roll_side=False)
    build_bowl_vessel("SM_SET01_AcornCupSide", 0.088, 0.105, 0.016, cols["Render"], mat_wood, chipped=False, roll_side=True)

    # SET02: Three woven grass strips looping berry belly (taut + slack)
    for state, droop in [("Taut", 0.0), ("Slack", 0.11)]:
        for s_idx, x_off in enumerate((-0.11, 0.0, 0.11)):
            pts = [
                (Vector((x_off, 0.04, -0.34)), 0.024, 6),
                (Vector((x_off * 0.85, 0.18 - droop * 0.5, -0.14)), 0.026, 6),
                (Vector((x_off * 0.70, 0.14 - droop, 0.08)), 0.026, 6),
                (Vector((x_off * 0.90, 0.28 - droop * 0.6, 0.26)), 0.024, 6),
                (Vector((x_off, 0.06, 0.42)), 0.020, 6),
            ]
            build_tube(f"SM_SET02_Sling{state}_{s_idx + 1}", pts, cols["Render"], mat_weave, uv_scale=3.0)

    # SET03: Berry resting shelf (worn shallow bark cradle at D/J) + solid collision
    sh_bm = bmesh.new()
    uv_sh = sh_bm.loops.layers.uv.new("UVMap")
    bmesh.ops.create_cube(sh_bm, size=1.0)
    bmesh.ops.subdivide_edges(sh_bm, edges=sh_bm.edges[:], cuts=3, use_grid_fill=True)
    for v in sh_bm.verts:
        gx = v.co.x * 0.88
        gy = (v.co.z + 0.5) * 0.24
        gz = v.co.y * 0.56
        # Shallow worn cradle depression on top center for berry belly
        if gy > 0.16:
            cradle = math.exp(-((gx * 2.4) ** 2 + (gz * 2.8) ** 2))
            gy -= 0.06 * cradle
        v.co = g2b(gx, gy, gz)
    for f in sh_bm.faces:
        for lp in f.loops:
            lp[uv_sh].uv = (lp.vert.co.x * 1.4 + 0.5, lp.vert.co.y * 1.4 + 0.5)
    finalize_mesh(sh_bm, "SM_SET03_BerryRestingShelf", cols["Render"], mat_wood, smooth=True)
    col_sh = bmesh.new()
    bmesh.ops.create_cube(col_sh, size=1.0)
    bmesh.ops.scale(col_sh, vec=Vector((0.86, 0.54, 0.22)), verts=col_sh.verts[:])
    bmesh.ops.translate(col_sh, verts=col_sh.verts[:], vec=Vector((0.0, 0.0, 0.11)))
    finalize_mesh(col_sh, "COL_SET03_BerryRestingShelf", cols["Collision"], None, smooth=False)

    # SET04: Dew nut shell at A (resonant cup + dark centered wet drop-spot)
    build_bowl_vessel("SM_SET04_DewShellCup", 0.22, 0.14, 0.025, cols["Render"], mat_wood, chipped=False, roll_side=False)
    wet_bm = bmesh.new()
    uv_wt = wet_bm.loops.layers.uv.new("UVMap")
    bmesh.ops.create_circle(wet_bm, cap_ends=True, radius=0.075, segments=14)
    bmesh.ops.translate(wet_bm, verts=wet_bm.verts[:], vec=Vector((0.0, 0.0, 0.032)))
    for f in wet_bm.faces:
        for lp in f.loops:
            lp[uv_wt].uv = (lp.vert.co.x * 4.0 + 0.5, lp.vert.co.y * 4.0 + 0.5)
    finalize_mesh(wet_bm, "SM_SET04_DewWetSpot", cols["Render"], mat_wet, smooth=True)
    add_socket(cols["Sockets"], "Socket_SET04_DropTarget", Vector((0.0, 0.04, 0.0)))

    # SET05: Mismatched socks + wedged twig line at J back bark cleft
    build_tube("SM_SET05_TwigPeg", [
        (Vector((-0.78, 0.58, 0.0)), 0.045, 8),
        (Vector((0.0, 0.62, 0.04)), 0.036, 8),
        (Vector((0.78, 0.65, -0.02)), 0.028, 8),
    ], cols["Render"], mat_wood, uv_scale=1.5)
    build_tube("SM_SET05_TwineLine", [
        (Vector((-0.62, 0.59, 0.01)), 0.010, 6),
        (Vector((-0.20, 0.51, 0.03)), 0.010, 6),
        (Vector((0.20, 0.50, 0.02)), 0.010, 6),
        (Vector((0.62, 0.62, -0.01)), 0.010, 6),
    ], cols["Render"], mat_weave, uv_scale=4.0)
    # Two mismatched hanging socks
    for s_name, sx, top_y, leg_len, mat_s in [
        ("SockLong", -0.22, 0.50, 0.28, mat_knit),
        ("SockShort", 0.20, 0.49, 0.21, mat_knit_alt),
    ]:
        build_tube(f"SM_SET05_{s_name}", [
            (Vector((sx, top_y, 0.02)), 0.042, 8),
            (Vector((sx, top_y - leg_len * 0.65, 0.02)), 0.046, 8),
            (Vector((sx + 0.05, top_y - leg_len, 0.03)), 0.044, 8),
        ], cols["Render"], mat_s, uv_scale=3.0)

    # SET06: Plant-fibre woven basket (flat bottom at y=0, high arched handle)
    build_bowl_vessel("SM_SET06_BasketBody", 0.22, 0.30, 0.024, cols["Render"], mat_weave, chipped=False, roll_side=False)
    build_tube("SM_SET06_BasketHandle", [
        (Vector((-0.21, 0.29, 0.0)), 0.018, 8),
        (Vector((-0.18, 0.50, 0.0)), 0.018, 8),
        (Vector((0.0, 0.58, 0.0)), 0.018, 8),
        (Vector((0.18, 0.50, 0.0)), 0.018, 8),
        (Vector((0.21, 0.29, 0.0)), 0.018, 8),
    ], cols["Render"], mat_weave, uv_scale=3.0)

    # SET07: Sparse loaded dew web (2 asymmetric sagged strands + droplets)
    strand_a = [
        (Vector((-0.90, 0.52, 0.0)), 0.008, 6),
        (Vector((-0.30, 0.28, 0.04)), 0.008, 6),
        (Vector((0.35, 0.22, 0.06)), 0.008, 6),
        (Vector((0.92, 0.46, 0.0)), 0.008, 6),
    ]
    strand_b = [
        (Vector((-0.82, 0.36, -0.08)), 0.007, 6),
        (Vector((-0.22, 0.14, -0.04)), 0.007, 6),
        (Vector((0.30, 0.16, -0.02)), 0.007, 6),
        (Vector((0.84, 0.34, -0.06)), 0.007, 6),
    ]
    build_tube("SM_SET07_DewWebInner", strand_a, cols["Render"], mat_silk, uv_scale=2.0)
    build_tube("SM_SET07_DewWebOuter", strand_b, cols["Render"], mat_silk, uv_scale=2.0)
    dew_bm = bmesh.new()
    uv_dw = dew_bm.loops.layers.uv.new("UVMap")
    for p_g in [Vector((-0.26, 0.27, 0.04)), Vector((0.32, 0.21, 0.06)), Vector((-0.18, 0.13, -0.04)), Vector((0.28, 0.15, -0.02))]:
        temp = bmesh.new()
        bmesh.ops.create_icosphere(temp, subdivisions=1, radius=0.026)
        bmesh.ops.translate(temp, verts=temp.verts[:], vec=v_g2b(p_g))
        vm = {v: dew_bm.verts.new(v.co) for v in temp.verts}
        for f in temp.faces:
            nf = dew_bm.faces.new([vm[v] for v in f.verts])
            for lp in nf.loops:
                lp[uv_dw].uv = (0.5, 0.5)
        temp.free()
    finalize_mesh(dew_bm, "SM_SET07_DewWebDrops", cols["Render"], mat_dew, smooth=True)

    out_blend = OUT / "GroveProps-Handmade.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(out_blend))
    print(f"Saved {out_blend}")


if __name__ == "__main__":
    build_all()
