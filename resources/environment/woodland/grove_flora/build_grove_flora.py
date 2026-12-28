"""Generate Grove Flora textures and Blender 5.3 master for First Steps Grove (PLANT01-06, 09-12).

Run headless with Blender 5.3:
  /Applications/Blender.app/Contents/MacOS/Blender --background --python-exit-code 1 \
    --python resources/environment/woodland/grove_flora/build_grove_flora.py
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
    """Map Godot Y-up (gx, gy, gz) meters to Blender Z-up (x, -z, y)."""
    return Vector((gx, -gz, gy))


def v_g2b(v: Vector) -> Vector:
    return Vector((v.x, -v.z, v.y))


# ---------------------------------------------------------------------------
# Procedural Tileable PBR Texture Suite (512x512)
# ---------------------------------------------------------------------------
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
    n_low = _tile_noise(xx, yy, 501, 6, 6)
    n_mid = _tile_noise(xx, yy, 502, 18, 18)
    n_fine = _tile_noise(xx, yy, 503, 54, 54)

    # 1. Fresh veined woodland leaf (M_GroveFloraLeaf)
    cx = np.abs(xx - 0.5) * 2.0
    midrib = np.exp(-((cx) / 0.045) ** 2)
    lat_phase = yy * 14.0 - cx * 4.2
    lat_vein = np.exp(-(((lat_phase % 1.0) - 0.5) / 0.14) ** 2) * np.clip(1.0 - cx * 0.65, 0.2, 1.0)
    vein_mask = np.clip(0.85 * midrib + 0.45 * lat_vein, 0.0, 1.0)
    leaf_h = np.clip(0.42 * n_low + 0.25 * n_mid + 0.35 * vein_mask, 0.0, 1.0)
    leaf_base = np.array([0.27, 0.48, 0.18])
    leaf_sun = np.array([0.45, 0.66, 0.27])
    leaf_vein_col = np.array([0.62, 0.78, 0.44])
    leaf_alb = leaf_base[None, None, :] * (1.0 - leaf_h[:, :, None]) + leaf_sun[None, None, :] * leaf_h[:, :, None]
    leaf_alb = leaf_alb * (1.0 - 0.48 * vein_mask[:, :, None]) + leaf_vein_col[None, None, :] * (0.48 * vein_mask[:, :, None])
    leaf_nrm = _height_to_normal_gl(leaf_h, 3.2)
    leaf_rgh = np.clip(0.68 + 0.14 * (1.0 - vein_mask) + 0.06 * n_fine, 0.62, 0.88)

    # 2. Drying curled leaf margin & forest litter (M_GroveFloraLeafDry)
    dry_h = np.clip(0.48 * n_low + 0.32 * n_mid + 0.25 * vein_mask, 0.0, 1.0)
    dry_dark = np.array([0.46, 0.36, 0.18])
    dry_warm = np.array([0.69, 0.56, 0.26])
    dry_alb = dry_dark[None, None, :] * (1.0 - dry_h[:, :, None]) + dry_warm[None, None, :] * dry_h[:, :, None]
    dry_nrm = _height_to_normal_gl(dry_h, 3.4)
    dry_rgh = np.clip(0.84 + 0.10 * (1.0 - dry_h), 0.78, 0.96)

    # 3. Dimpled strawberry flesh with golden achene seeds (M_GroveFloraBerry)
    sx = xx * 14.0
    sy = yy * 14.0 + 0.5 * (np.floor(sx) % 2.0)
    dx = (sx % 1.0) - 0.5
    dy = (sy % 1.0) - 0.5
    dist2 = dx * dx + dy * dy
    pit = np.exp(-dist2 / 0.055)
    seed_dot = np.exp(-dist2 / 0.012)
    berry_h = np.clip(0.82 - 0.55 * pit + 0.22 * seed_dot + 0.08 * (n_mid - 0.5), 0.0, 1.0)
    berry_red = np.array([0.82, 0.17, 0.14])
    berry_deep = np.array([0.56, 0.09, 0.10])
    berry_seed = np.array([0.92, 0.78, 0.42])
    berry_alb = berry_deep[None, None, :] * pit[:, :, None] + berry_red[None, None, :] * (1.0 - pit[:, :, None])
    berry_alb = berry_alb * (1.0 - 0.85 * seed_dot[:, :, None]) + berry_seed[None, None, :] * (0.85 * seed_dot[:, :, None])
    berry_nrm = _height_to_normal_gl(berry_h, 4.0)
    berry_rgh = np.clip(0.46 + 0.18 * pit + 0.05 * n_fine, 0.42, 0.72)

    # 4. Ribbed seed husk (M_GroveFloraHusk)
    rib = 0.5 + 0.5 * np.cos(2.0 * math.pi * (xx * 18.0 + 0.12 * n_low))
    husk_h = np.clip(0.65 * rib + 0.22 * n_mid + 0.13 * n_fine, 0.0, 1.0)
    husk_dark = np.array([0.38, 0.25, 0.16])
    husk_light = np.array([0.63, 0.45, 0.28])
    husk_alb = husk_dark[None, None, :] * (1.0 - husk_h[:, :, None]) + husk_light[None, None, :] * husk_h[:, :, None]
    husk_nrm = _height_to_normal_gl(husk_h, 3.8)
    husk_rgh = np.clip(0.80 + 0.12 * (1.0 - rib), 0.74, 0.94)

    # 5. Amber woodland fungi cap (M_GroveFloraFungi)
    spot = np.clip((n_mid - 0.68) * 3.0, 0.0, 1.0)
    fungi_h = np.clip(0.55 * n_low + 0.25 * n_mid + 0.20 * spot, 0.0, 1.0)
    fungi_base = np.array([0.84, 0.54, 0.25])
    fungi_edge = np.array([0.93, 0.74, 0.44])
    fungi_spot = np.array([0.66, 0.36, 0.16])
    fungi_alb = fungi_base[None, None, :] * (1.0 - fungi_h[:, :, None]) + fungi_edge[None, None, :] * fungi_h[:, :, None]
    fungi_alb = fungi_alb * (1.0 - 0.45 * spot[:, :, None]) + fungi_spot[None, None, :] * (0.45 * spot[:, :, None])
    fungi_nrm = _height_to_normal_gl(fungi_h, 2.5)
    fungi_rgh = np.clip(0.64 + 0.14 * (1.0 - fungi_h), 0.58, 0.84)

    # 6. Pocket birth bud bark-toned outer scale (M_GroveFloraBud)
    fiber = 0.5 + 0.5 * np.cos(2.0 * math.pi * (xx * 24.0 + 0.15 * np.sin(2.0 * math.pi * yy)))
    bud_h = np.clip(0.52 * fiber + 0.32 * n_low + 0.16 * n_fine, 0.0, 1.0)
    bud_cav = np.array([0.33, 0.24, 0.19])
    bud_ridge = np.array([0.56, 0.42, 0.31])
    bud_alb = bud_cav[None, None, :] * (1.0 - bud_h[:, :, None]) + bud_ridge[None, None, :] * bud_h[:, :, None]
    bud_nrm = _height_to_normal_gl(bud_h, 3.6)
    bud_rgh = np.clip(0.84 + 0.10 * (1.0 - bud_h), 0.78, 0.96)

    def pack(prefix: str, alb, nrm, rgh):
        return [
            _save_texture(f"{prefix}_BaseColor", alb, False, size),
            _save_texture(f"{prefix}_NormalGL", nrm, True, size),
            _save_texture(f"{prefix}_Roughness", np.repeat(rgh[:, :, None], 3, axis=2), True, size),
        ]

    return {
        "M_GroveFloraLeaf": pack("T_GroveFloraLeaf", leaf_alb, leaf_nrm, leaf_rgh),
        "M_GroveFloraLeafDry": pack("T_GroveFloraLeafDry", dry_alb, dry_nrm, dry_rgh),
        "M_GroveFloraBerry": pack("T_GroveFloraBerry", berry_alb, berry_nrm, berry_rgh),
        "M_GroveFloraHusk": pack("T_GroveFloraHusk", husk_alb, husk_nrm, husk_rgh),
        "M_GroveFloraFungi": pack("T_GroveFloraFungi", fungi_alb, fungi_nrm, fungi_rgh),
        "M_GroveFloraBud": pack("T_GroveFloraBud", bud_alb, bud_nrm, bud_rgh),
    }


def make_pbr_material(name: str, maps: list[bpy.types.Image], normal_strength: float = 0.65, uv_repeat: float = 1.0) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    shader = nodes.get("Principled BSDF")
    shader.inputs["Specular IOR Level"].default_value = 0.24

    tex_coord = nodes.new("ShaderNodeTexCoord")
    tex_coord.location = (-950, 0)
    mapping = nodes.new("ShaderNodeMapping")
    mapping.location = (-750, 0)
    mapping.inputs["Scale"].default_value = (uv_repeat, uv_repeat, 1.0)
    links.new(tex_coord.outputs["UV"], mapping.inputs["Vector"])

    img_alb, img_nrm, img_rgh = maps
    for idx, (img, slot, y_off) in enumerate([(img_alb, "Base Color", 260), (img_nrm, "Normal", -20), (img_rgh, "Roughness", -300)]):
        tn = nodes.new("ShaderNodeTexImage")
        tn.image = img
        tn.location = (-500, y_off)
        links.new(mapping.outputs["Vector"], tn.inputs["Vector"])
        if slot == "Normal":
            nmap = nodes.new("ShaderNodeNormalMap")
            nmap.inputs["Strength"].default_value = normal_strength
            nmap.location = (-220, -20)
            links.new(tn.outputs["Color"], nmap.inputs["Color"])
            links.new(nmap.outputs["Normal"], shader.inputs["Normal"])
        else:
            links.new(tn.outputs["Color"], shader.inputs[slot])
    return mat


def make_flat_material(name: str, rgba: tuple[float, float, float, float], roughness: float = 0.78, spec: float = 0.22) -> bpy.types.Material:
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
    empty.empty_display_size = 0.14
    empty.location = v_g2b(godot_pos)
    collection.objects.link(empty)
    return empty


def _subdivide_spine(spine_pts: list[tuple[Vector, float, float, float]], steps: int = 3) -> list[tuple[Vector, float, float, float]]:
    if len(spine_pts) < 2:
        return spine_pts
    out = []
    for i in range(len(spine_pts) - 1):
        p0, hw0, f0, r0 = spine_pts[i]
        p1, hw1, f1, r1 = spine_pts[i + 1]
        p_prev = spine_pts[max(0, i - 1)][0]
        p_next = spine_pts[min(len(spine_pts) - 1, i + 2)][0]
        sub_n = steps if i < len(spine_pts) - 2 else steps + 1
        for k in range(sub_n):
            t = k / float(steps)
            t2 = t * t
            t3 = t2 * t
            # Catmull-Rom smooth organic curve along leaf spine
            pos = 0.5 * (
                (2.0 * p0)
                + (-p_prev + p1) * t
                + (2.0 * p_prev - 5.0 * p0 + 4.0 * p1 - p_next) * t2
                + (-p_prev + 3.0 * p0 - 3.0 * p1 + p_next) * t3
            )
            out.append((pos, hw0 + (hw1 - hw0) * t, f0 + (f1 - f0) * t, r0 + (r1 - r0) * t))
    return out


def build_leaf_blade_mesh(
    name: str,
    spine_pts: list[tuple[Vector, float, float, float]],
    thickness: float,
    col: bpy.types.Collection,
    mat: bpy.types.Material,
    tear_idx: int = -1,
) -> bpy.types.Object:
    """Build a solid 2-sided organic leaf blade from spline-smoothed spine."""
    smooth_pts = _subdivide_spine(spine_pts, 3)
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    cols_u = 9
    rows_v = len(smooth_pts)
    top_grid: list[list[bmesh.types.BMVert]] = []
    bot_grid: list[list[bmesh.types.BMVert]] = []

    for r_i, (c_g, hw, fold_y, roll) in enumerate(smooth_pts):
        if r_i == 0:
            fwd = (smooth_pts[1][0] - c_g).normalized()
        elif r_i == rows_v - 1:
            fwd = (c_g - smooth_pts[-2][0]).normalized()
        else:
            fwd = (smooth_pts[r_i + 1][0] - smooth_pts[r_i - 1][0]).normalized()
        side = fwd.cross(Vector((0.0, 1.0, 0.0))).normalized()
        up = side.cross(fwd).normalized()
        cr, sr = math.cos(roll), math.sin(roll)
        side_r = side * cr + up * sr
        up_r = up * cr - side * sr

        row_t, row_b = [], []
        for u_i in range(cols_u):
            u_s = (u_i / float(cols_u - 1)) * 2.0 - 1.0
            w_scale = 0.72 if (tear_idx >= 0 and (r_i // 3) == tear_idx and u_s > 0.45) else 1.0
            x_off = u_s * hw * w_scale
            # V-crease in center + gentle curl toward edges
            y_off = abs(u_s) * fold_y - 0.08 * fold_y * (u_s * u_s)
            p_top = c_g + side_r * x_off + up_r * y_off
            p_bot = p_top - up_r * thickness
            row_t.append(bm.verts.new(v_g2b(p_top)))
            row_b.append(bm.verts.new(v_g2b(p_bot)))
        top_grid.append(row_t)
        bot_grid.append(row_b)

    for r in range(rows_v - 1):
        v0 = r / float(rows_v - 1)
        v1 = (r + 1) / float(rows_v - 1)
        for u in range(cols_u - 1):
            u0 = u / float(cols_u - 1)
            u1 = (u + 1) / float(cols_u - 1)
            f_top = bm.faces.new((top_grid[r][u], top_grid[r][u + 1], top_grid[r + 1][u + 1], top_grid[r + 1][u]))
            for lp, uv in zip(f_top.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                lp[uv_layer].uv = uv
            f_bot = bm.faces.new((bot_grid[r][u + 1], bot_grid[r][u], bot_grid[r + 1][u], bot_grid[r + 1][u + 1]))
            for lp, uv in zip(f_bot.loops, [(u1, v0), (u0, v0), (u0, v1), (u1, v1)]):
                lp[uv_layer].uv = uv
        # Left & right edge walls
        fl = bm.faces.new((bot_grid[r][0], top_grid[r][0], top_grid[r + 1][0], bot_grid[r + 1][0]))
        fr = bm.faces.new((top_grid[r][-1], bot_grid[r][-1], bot_grid[r + 1][-1], top_grid[r + 1][-1]))
        for f_e in (fl, fr):
            for lp in f_e.loops:
                lp[uv_layer].uv = (0.05, 0.5 * (v0 + v1))
    # Cap base & tip
    for u in range(cols_u - 1):
        fb = bm.faces.new((bot_grid[0][u], bot_grid[0][u + 1], top_grid[0][u + 1], top_grid[0][u]))
        ft = bm.faces.new((top_grid[-1][u], top_grid[-1][u + 1], bot_grid[-1][u + 1], bot_grid[-1][u]))
        for f_e in (fb, ft):
            for lp in f_e.loops:
                lp[uv_layer].uv = (0.5, 0.5)

    return finalize_mesh(bm, name, col, mat, smooth=True)


def build_tube(name: str, rings: list[tuple[Vector, float, int]], col: bpy.types.Collection, mat: bpy.types.Material | None, uv_scale: float = 1.0) -> bpy.types.Object:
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
        verts = []
        for s in range(segs):
            a = 2.0 * math.pi * (s / float(segs))
            p_g = c_g + side * (math.cos(a) * rad) + up * (math.sin(a) * rad)
            verts.append(bm.verts.new(v_g2b(p_g)))
        ring_verts.append(verts)
    for i in range(len(ring_verts) - 1):
        r0, r1 = ring_verts[i], ring_verts[i + 1]
        v0, v1 = v_coords[i], v_coords[i + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            f = bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
            for lp, uv in zip(f.loops, [(s / segs, v0), ((s + 1) / segs, v0), ((s + 1) / segs, v1), (s / segs, v1)]):
                lp[uv_layer].uv = uv
    c0 = bm.verts.new(v_g2b(rings[0][0]))
    c1 = bm.verts.new(v_g2b(rings[-1][0]))
    for s in range(segs):
        sn = (s + 1) % segs
        f0 = bm.faces.new((c0, ring_verts[0][sn], ring_verts[0][s]))
        f1 = bm.faces.new((c1, ring_verts[-1][s], ring_verts[-1][sn]))
        for f_e in (f0, f1):
            for lp in f_e.loops:
                lp[uv_layer].uv = (0.5, 0.5)
    return finalize_mesh(bm, name, col, mat, smooth=True)


def build_strawberry_mesh(name: str, center_g: Vector, radius: float, height: float, col: bpy.types.Collection,
                          mat_berry: bpy.types.Material, mat_calyx: bpy.types.Material,
                          tilt_x: float = 0.0, juice_tint: bool = False) -> None:
    """Create a plump faceted strawberry mesh + 5-lobed green calyx."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    bmesh.ops.create_uvsphere(bm, u_segments=16, v_segments=10, radius=1.0)
    ca, sa = math.cos(tilt_x), math.sin(tilt_x)
    for v in bm.verts:
        # Original UV sphere has poles on Z (up). Map into plump teardrop berry.
        z_n = v.co.z  # -1..+1
        taper = 0.48 + 0.56 * ((z_n + 1.0) * 0.5) ** 0.72
        if z_n > 0.72:
            taper *= 0.85
        px = v.co.x * radius * taper
        py = v.co.z * (height * 0.5)
        pz = v.co.y * radius * taper
        if juice_tint and pz < -radius * 0.35:
            pz *= 0.86  # subtle weighted flat resting side
        # Tilt in XY/YZ around origin
        ty = py * ca - pz * sa
        tz = py * sa + pz * ca
        v.co = g2b(center_g.x + px, center_g.y + ty, center_g.z + tz)
    for f in bm.faces:
        for lp in f.loops:
            co = lp.vert.co
            lp[uv_layer].uv = (math.atan2(co.y, co.x) / (2.0 * math.pi) + 0.5, (co.z - v_g2b(center_g).z) / max(0.05, height) + 0.5)
    finalize_mesh(bm, name, col, mat_berry, smooth=True)

    # 5-lobed calyx sitting atop shoulder
    cal_bm = bmesh.new()
    uv_c = cal_bm.loops.layers.uv.new("UVMap")
    top_local = Vector((0.0, height * 0.44 * ca, height * 0.44 * sa)) + center_g
    for i in range(5):
        ang = (2.0 * math.pi * i) / 5.0
        dir_xz = Vector((math.cos(ang), 0.16, math.sin(ang))).normalized()
        pts = [top_local, top_local + dir_xz * (radius * 0.62), top_local + dir_xz * (radius * 1.15) - Vector((0.0, radius * 0.25, 0.0))]
        w0 = Vector((-dir_xz.z, 0.0, dir_xz.x)) * (radius * 0.28)
        v_list = [
            cal_bm.verts.new(v_g2b(pts[0] - w0 * 0.5)),
            cal_bm.verts.new(v_g2b(pts[0] + w0 * 0.5)),
            cal_bm.verts.new(v_g2b(pts[1] + w0)),
            cal_bm.verts.new(v_g2b(pts[2])),
            cal_bm.verts.new(v_g2b(pts[1] - w0)),
        ]
        f = cal_bm.faces.new(v_list)
        for lp in f.loops:
            lp[uv_c].uv = (0.5, 0.3 + 0.1 * i)
    finalize_mesh(cal_bm, f"{name}_Calyx", col, mat_calyx, smooth=True)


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
    mat_leaf = make_pbr_material("M_GroveFloraLeaf", maps["M_GroveFloraLeaf"], normal_strength=0.65)
    mat_leaf_dry = make_pbr_material("M_GroveFloraLeafDry", maps["M_GroveFloraLeafDry"], normal_strength=0.70)
    mat_berry = make_pbr_material("M_GroveFloraBerry", maps["M_GroveFloraBerry"], normal_strength=0.78)
    mat_berry_stained = mat_berry
    mat_husk = make_pbr_material("M_GroveFloraHusk", maps["M_GroveFloraHusk"], normal_strength=0.72)
    mat_husk_inner = make_flat_material("M_GroveFloraHuskInner", (0.88, 0.80, 0.65, 1.0), roughness=0.58)
    mat_fungi = make_pbr_material("M_GroveFloraFungi", maps["M_GroveFloraFungi"], normal_strength=0.55)
    mat_gills = make_flat_material("M_GroveFloraGills", (0.90, 0.84, 0.72, 1.0), roughness=0.82)
    mat_bud_outer = make_pbr_material("M_GroveFloraBud", maps["M_GroveFloraBud"], normal_strength=0.68)
    mat_bud_inner = make_flat_material("M_GroveFloraBudInner", (0.94, 0.89, 0.83, 1.0), roughness=0.88)
    mat_petal_white = make_flat_material("M_GroveFloraPetalWhite", (0.96, 0.94, 0.88, 1.0), roughness=0.62)
    mat_tassel = make_flat_material("M_GroveFloraTassel", (0.83, 0.75, 0.36, 1.0), roughness=0.78)
    mat_bell_lav = make_flat_material("M_GroveFloraBellLav", (0.64, 0.54, 0.82, 1.0), roughness=0.68)
    mat_bell_in = make_flat_material("M_GroveFloraBellLining", (0.88, 0.84, 0.95, 1.0), roughness=0.74)
    mat_dew = make_flat_material("M_GroveFloraDew", (0.76, 0.90, 0.94, 1.0), roughness=0.06, spec=0.60)
    mat_ref = make_flat_material("M_ReferenceChibi", (0.85, 0.55, 0.35, 1.0), roughness=0.70)

    # Chibi H=1.20m reference gauge at local origin (hidden from export)
    ref_bm = bmesh.new()
    bmesh.ops.create_cone(ref_bm, cap_ends=True, cap_tris=False, segments=14, radius1=0.28, radius2=0.24, depth=1.20)
    bmesh.ops.translate(ref_bm, verts=ref_bm.verts[:], vec=Vector((0.0, 0.0, 0.60)))
    finalize_mesh(ref_bm, "Chibi_H_1_20m", cols["Reference_Chibi_H"], mat_ref, smooth=True)

    # -----------------------------------------------------------------------
    # PLANT01: Leaf shelter (placed at A (-15.0, 2.0, 48.0), local ground = 0)
    # Two broad veined leaves overhead screening M from A + one dried curled flank
    # leaf framing the path curve without intruding on walk path or 4.0m behind A!
    # -----------------------------------------------------------------------
    roof_a = [
        (Vector((-4.6, -0.35, 2.2)), 0.70, 0.20, -0.18),
        (Vector((-3.4, 2.15, 0.6)), 1.65, 0.34, -0.12),
        (Vector((-1.2, 4.10, -1.8)), 2.25, 0.42, -0.05),
        (Vector((1.0, 4.85, -4.4)), 1.95, 0.32, 0.04),
        (Vector((2.8, 4.35, -6.2)), 0.55, 0.14, 0.08),
    ]
    roof_b = [
        (Vector((-5.2, -0.35, -1.6)), 0.65, 0.18, 0.20),
        (Vector((-3.8, 1.95, -3.0)), 1.50, 0.28, 0.16),
        (Vector((-1.6, 3.65, -4.6)), 1.95, 0.32, 0.08),
        (Vector((0.6, 3.95, -6.4)), 1.45, 0.24, 0.04),
        (Vector((2.0, 3.30, -7.8)), 0.45, 0.12, 0.00),
    ]
    curled_flank = [
        (Vector((-3.6, -0.20, -3.8)), 0.48, 0.22, 0.65),
        (Vector((-3.1, 1.35, -4.8)), 1.05, 0.35, 0.48),
        (Vector((-2.4, 2.45, -5.8)), 1.15, 0.40, 0.32),
        (Vector((-1.8, 2.95, -6.8)), 0.42, 0.18, 0.18),
    ]
    build_leaf_blade_mesh("SM_PLANT01_ShelterRoofMain", roof_a, 0.07, cols["Render"], mat_leaf)
    build_leaf_blade_mesh("SM_PLANT01_ShelterRoofDry", roof_b, 0.07, cols["Render"], mat_leaf_dry, tear_idx=2)
    build_leaf_blade_mesh("SM_PLANT01_ShelterFlankCurl", curled_flank, 0.06, cols["Render"], mat_leaf_dry, tear_idx=1)

    # -----------------------------------------------------------------------
    # PLANT02: Berry reveal plant (Station B, grounded origin (0,0,0))
    # Towering ~2.35 m tree-height flowering stem with overhead white blossom & berry at Chibi eye height
    # -----------------------------------------------------------------------
    build_tube("SM_PLANT02_StemFork", [
        (Vector((0.0, 0.0, 0.0)), 0.078, 10),
        (Vector((0.08, 0.95, -0.05)), 0.062, 10),
        (Vector((0.14, 1.85, -0.10)), 0.048, 10),
    ], cols["Render"], mat_leaf)
    build_tube("SM_PLANT02_BerryPedicel", [
        (Vector((0.08, 0.98, -0.05)), 0.036, 8),
        (Vector((-0.34, 1.24, 0.16)), 0.028, 8),
        (Vector((-0.46, 1.12, 0.24)), 0.022, 8),
    ], cols["Render"], mat_leaf)
    build_strawberry_mesh("SM_PLANT02_BerryFruit", Vector((-0.46, 0.92, 0.24)), 0.22, 0.44, cols["Render"], mat_berry, mat_leaf, tilt_x=0.14)
    build_tube("SM_PLANT02_BlossomPedicel", [
        (Vector((0.14, 1.85, -0.10)), 0.036, 8),
        (Vector((0.48, 2.26, 0.14)), 0.028, 8),
    ], cols["Render"], mat_leaf)
    # Bold 0.56 m-wide 5-petal white blossom canopy overhead facing B viewer
    blossom_center = Vector((0.50, 2.30, 0.16))
    pet_bm = bmesh.new()
    uv_p = pet_bm.loops.layers.uv.new("UVMap")
    for i in range(5):
        a = 2.0 * math.pi * (i / 5.0)
        d = Vector((math.cos(a), 0.14, math.sin(a))).normalized()
        s_vec = Vector((-d.z, 0.0, d.x)) * 0.13
        p0 = blossom_center
        p1 = blossom_center + d * 0.18 + Vector((0.0, 0.03, 0.0))
        p2 = blossom_center + d * 0.34
        f = pet_bm.faces.new([
            pet_bm.verts.new(v_g2b(p0)),
            pet_bm.verts.new(v_g2b(p1 + s_vec)),
            pet_bm.verts.new(v_g2b(p2)),
            pet_bm.verts.new(v_g2b(p1 - s_vec)),
        ])
        for lp in f.loops:
            lp[uv_p].uv = (0.5, 0.5)
    finalize_mesh(pet_bm, "SM_PLANT02_BlossomPetals", cols["Render"], mat_petal_white, smooth=True)
    add_socket(cols["Sockets"], "Socket_PLANT02_StemFork", Vector((0.08, 0.98, -0.05)))
    add_socket(cols["Sockets"], "Socket_PLANT02_BerryPivot", Vector((-0.34, 1.24, 0.16)))
    add_socket(cols["Sockets"], "Socket_PLANT02_BerryTip", Vector((-0.46, 0.68, 0.27)))
    add_socket(cols["Sockets"], "Socket_PLANT02_BeeLanding", blossom_center + Vector((0.0, 0.08, 0.05)))

    # -----------------------------------------------------------------------
    # PLANT03: Loose berry (2 states: upright tilted + settled juice-stained)
    # -----------------------------------------------------------------------
    build_strawberry_mesh("SM_PLANT03_LooseBerry", Vector((0.0, 0.19, 0.0)), 0.18, 0.36, cols["Render"], mat_berry, mat_leaf, tilt_x=0.45, juice_tint=False)
    build_strawberry_mesh("SM_PLANT03_LooseBerrySettled", Vector((0.0, 0.16, 0.0)), 0.18, 0.36, cols["Render"], mat_berry_stained, mat_leaf, tilt_x=1.22, juice_tint=True)

    # -----------------------------------------------------------------------
    # PLANT04: Torso seed (Station C: ~0.52m split ribbed husk, satin lining)
    # -----------------------------------------------------------------------
    husk_bm = bmesh.new()
    uv_hk = husk_bm.loops.layers.uv.new("UVMap")
    bmesh.ops.create_uvsphere(husk_bm, u_segments=16, v_segments=10, radius=1.0)
    for v in husk_bm.verts:
        # Outer ribbed seed hull split along +Z gap
        vx, vy, vz = v.co.x * 0.23, v.co.z * 0.28 + 0.26, v.co.y * 0.19
        if vz > 0.08 and abs(vx) < 0.10:
            vx *= 1.45
            vz = 0.04
        v.co = g2b(vx, vy, vz)
    for f in husk_bm.faces:
        for lp in f.loops:
            lp[uv_hk].uv = (lp.vert.co.x * 2.2 + 0.5, lp.vert.co.z * 2.2)
    finalize_mesh(husk_bm, "SM_PLANT04_TorsoSeedHusk", cols["Render"], mat_husk, smooth=True)
    in_bm = bmesh.new()
    uv_in = in_bm.loops.layers.uv.new("UVMap")
    bmesh.ops.create_uvsphere(in_bm, u_segments=12, v_segments=8, radius=0.14)
    bmesh.ops.scale(in_bm, vec=Vector((1.0, 0.65, 1.35)), verts=in_bm.verts[:])
    bmesh.ops.translate(in_bm, verts=in_bm.verts[:], vec=v_g2b(Vector((0.0, 0.26, 0.04))))
    for f in in_bm.faces:
        for lp in f.loops:
            lp[uv_in].uv = (0.5, 0.5)
    finalize_mesh(in_bm, "SM_PLANT04_TorsoSeedInner", cols["Render"], mat_husk_inner, smooth=True)

    # -----------------------------------------------------------------------
    # PLANT05: Catkin tassels hanging from LowTasselLimb (3 distinct poses)
    # Local origin = twig attachment top (hangs DOWNWARD to y = -0.78m)
    # -----------------------------------------------------------------------
    for slug, swing_x, flare in [("A", 0.02, 0.04), ("B", -0.05, 0.06), ("Brushed", 0.22, 0.12)]:
        t_rings = [
            (Vector((0.0, 0.0, 0.0)), 0.022, 8),
            (Vector((swing_x * 0.3, -0.24, flare * 0.3)), 0.052, 8),
            (Vector((swing_x * 0.7, -0.52, flare * 0.7)), 0.064, 8),
            (Vector((swing_x, -0.76, flare)), 0.030, 8),
        ]
        build_tube(f"SM_PLANT05_Tassel{slug}", t_rings, cols["Render"], mat_tassel, uv_scale=2.0)
    add_socket(cols["Sockets"], "Socket_PLANT05_PollenBurst", Vector((0.02, -0.76, 0.04)))

    # -----------------------------------------------------------------------
    # PLANT06: Bell cup (tree-height miniature scale: 2.45-3.55 m tall anchored at y=0)
    # -----------------------------------------------------------------------
    for variant, height, reach, cup_r, cup_h, stem_r, cup_tilt in [
        ("Hero", 3.55, 0.85, 0.54, 0.52, 0.085, -0.28),
        ("DressA", 2.95, 0.72, 0.44, 0.44, 0.072, -0.45),
        ("DressB", 2.45, 0.60, 0.38, 0.38, 0.062, -0.20),
    ]:
        stem_pts = [
            (Vector((0.0, 0.0, 0.0)), stem_r, 10),
            (Vector((reach * 0.18, height * 0.44, reach * 0.20)), stem_r * 0.80, 10),
            (Vector((reach * 0.58, height * 0.86, reach * 0.55)), stem_r * 0.65, 10),
            (Vector((reach, height, reach * 0.82)), stem_r * 0.75, 10),
        ]
        build_tube(f"SM_PLANT06_Bell{variant}_Stem", stem_pts, cols["Render"], mat_leaf)
        # Flared 5-lobed upturned lavender cup at fairy tree-crown height
        cup_bm = bmesh.new()
        uv_cp = cup_bm.loops.layers.uv.new("UVMap")
        mouth = Vector((reach, height, reach * 0.82))
        segs = 18
        ring_base = []
        ring_lip = []
        for s in range(segs):
            a = 2.0 * math.pi * (s / float(segs))
            lobe = 1.0 + 0.18 * math.cos(a * 5.0)
            p_b = mouth + Vector((math.cos(a) * (cup_r * 0.22), -0.05, math.sin(a) * (cup_r * 0.22)))
            p_l = mouth + Vector((
                math.cos(a) * cup_r * lobe,
                cup_h + (cup_h * 0.26) * math.cos(a * 5.0),
                math.sin(a) * cup_r * lobe,
            ))
            p_l.z += cup_tilt * 0.18
            ring_base.append(cup_bm.verts.new(v_g2b(p_b)))
            ring_lip.append(cup_bm.verts.new(v_g2b(p_l)))
        for s in range(segs):
            sn = (s + 1) % segs
            f = cup_bm.faces.new((ring_base[s], ring_base[sn], ring_lip[sn], ring_lip[s]))
            for lp in f.loops:
                lp[uv_cp].uv = (s / float(segs), 0.5)
        bmesh.ops.solidify(cup_bm, geom=cup_bm.faces[:], thickness=0.032)
        finalize_mesh(cup_bm, f"SM_PLANT06_Bell{variant}_Cup", cols["Render"], mat_bell_lav, smooth=True)
    add_socket(cols["Sockets"], "Socket_PLANT06_BellCatch", Vector((0.85, 3.85, 0.70)))

    # -----------------------------------------------------------------------
    # PLANT09: Fungi family (button + broad gilled cap + fitted collision)
    # -----------------------------------------------------------------------
    def build_mushroom(slug: str, cap_r: float, cap_h: float, stem_h: float, with_col: bool) -> None:
        build_tube(f"SM_PLANT09_{slug}_Stem", [
            (Vector((0.0, 0.0, 0.0)), cap_r * 0.28, 10),
            (Vector((0.0, stem_h * 0.55, 0.0)), cap_r * 0.20, 10),
            (Vector((0.0, stem_h, 0.0)), cap_r * 0.22, 10),
        ], cols["Render"], mat_gills)
        cap_bm = bmesh.new()
        uv_m = cap_bm.loops.layers.uv.new("UVMap")
        bmesh.ops.create_uvsphere(cap_bm, u_segments=16, v_segments=8, radius=1.0)
        for v in cap_bm.verts:
            z_n = v.co.z
            r_sc = cap_r * (1.0 if z_n >= 0.0 else 0.95)
            h_sc = cap_h * z_n if z_n >= 0.0 else cap_h * 0.14 * z_n
            v.co = g2b(v.co.x * r_sc, stem_h + h_sc, v.co.y * r_sc)
        for f in cap_bm.faces:
            for lp in f.loops:
                co = lp.vert.co
                lp[uv_m].uv = (co.x / max(0.1, cap_r) * 0.5 + 0.5, co.y / max(0.1, cap_r) * 0.5 + 0.5)
        finalize_mesh(cap_bm, f"SM_PLANT09_{slug}_Cap", cols["Render"], mat_fungi, smooth=True)
        if with_col:
            col_bm = bmesh.new()
            bmesh.ops.create_cone(col_bm, cap_ends=True, cap_tris=False, segments=14, radius1=cap_r * 0.94, radius2=cap_r * 0.84, depth=cap_h * 0.55)
            bmesh.ops.translate(col_bm, verts=col_bm.verts[:], vec=Vector((0.0, 0.0, stem_h + cap_h * 0.15)))
            finalize_mesh(col_bm, f"COL_PLANT09_{slug}", cols["Collision"], None, smooth=False)

    build_mushroom("FungiButton", 0.20, 0.16, 0.24, False)
    build_mushroom("FungiBroadCap", 0.62, 0.26, 0.36, True)

    # -----------------------------------------------------------------------
    # PLANT10: Folded dew leaf scoop (Station H pool edge, pivot at petiole)
    # -----------------------------------------------------------------------
    build_leaf_blade_mesh("SM_PLANT10_FoldedDewLeaf", [
        (Vector((0.0, 0.05, 0.0)), 0.10, 0.06, 0.0),
        (Vector((0.0, 0.24, 0.28)), 0.34, 0.18, 0.0),
        (Vector((0.0, 0.16, 0.68)), 0.38, 0.22, 0.0),
        (Vector((0.0, 0.04, 1.02)), 0.14, 0.10, 0.0),
    ], 0.025, cols["Render"], mat_leaf)
    drop_bm = bmesh.new()
    uv_dr = drop_bm.loops.layers.uv.new("UVMap")
    bmesh.ops.create_icosphere(drop_bm, subdivisions=2, radius=0.065)
    bmesh.ops.translate(drop_bm, verts=drop_bm.verts[:], vec=v_g2b(Vector((0.0, 0.12, 0.82))))
    for f in drop_bm.faces:
        for lp in f.loops:
            lp[uv_dr].uv = (lp.vert.co.x + 0.5, lp.vert.co.z + 0.5)
    finalize_mesh(drop_bm, "SM_PLANT10_DewDrop", cols["Render"], mat_dew, smooth=True)
    add_socket(cols["Sockets"], "Socket_PLANT10_PetiolePivot", Vector((0.0, 0.05, 0.0)))
    add_socket(cols["Sockets"], "Socket_PLANT10_DewOutlet", Vector((0.0, 0.02, 1.04)))

    # -----------------------------------------------------------------------
    # PLANT11: Pocket birth bud (Station L: 3-lobe bark-clad shell + pale inner fold)
    # -----------------------------------------------------------------------
    for lobe_i in range(3):
        ang = (2.0 * math.pi * lobe_i) / 3.0 + 0.35
        dx, dz = math.cos(ang), math.sin(ang)
        l_bm = bmesh.new()
        uv_b = l_bm.loops.layers.uv.new("UVMap")
        bmesh.ops.create_uvsphere(l_bm, u_segments=12, v_segments=10, radius=1.0)
        for v in l_bm.verts:
            # Curved cupped petal lobe leaning inward to form enclosed dome H=1.42m
            py = (v.co.z + 1.0) * 0.72
            radial = 0.22 + 0.16 * math.sin((v.co.z + 1.0) * 0.5 * math.pi)
            if py > 1.05:
                radial *= 0.68
            px = v.co.x * 0.34
            pz = v.co.y * 0.15 + radial
            # Rotate around Y by ang
            rx = px * math.cos(ang) - pz * math.sin(ang)
            rz = px * math.sin(ang) + pz * math.cos(ang)
            v.co = g2b(rx, py, rz)
        for f in l_bm.faces:
            for lp in f.loops:
                lp[uv_b].uv = (lp.vert.co.x * 1.1 + 0.5, lp.vert.co.z * 0.9)
        finalize_mesh(l_bm, f"SM_PLANT11_BudLobe{lobe_i + 1}", cols["Render"], mat_bud_outer, smooth=True)
        add_socket(cols["Sockets"], f"Socket_PLANT11_LobeHinge_{lobe_i + 1}", Vector((dx * 0.25, 0.06, dz * 0.25)))

    inner_bud_bm = bmesh.new()
    uv_ib = inner_bud_bm.loops.layers.uv.new("UVMap")
    bmesh.ops.create_uvsphere(inner_bud_bm, u_segments=12, v_segments=8, radius=0.22)
    bmesh.ops.scale(inner_bud_bm, vec=Vector((1.0, 1.0, 1.9)), verts=inner_bud_bm.verts[:])
    bmesh.ops.translate(inner_bud_bm, verts=inner_bud_bm.verts[:], vec=v_g2b(Vector((0.0, 0.44, 0.0))))
    for f in inner_bud_bm.faces:
        for lp in f.loops:
            lp[uv_ib].uv = (0.5, 0.5)
    finalize_mesh(inner_bud_bm, "SM_PLANT11_BudVelvetCore", cols["Render"], mat_bud_inner, smooth=True)
    add_socket(cols["Sockets"], "Socket_PLANT11_NewbornSeat", Vector((0.0, 0.16, 0.28)))

    # -----------------------------------------------------------------------
    # PLANT12: Canopy skirt & boundary litter (beyond N, grounded at y=0, non-doorway)
    # -----------------------------------------------------------------------
    build_leaf_blade_mesh("SM_PLANT12_CanopySkirtA", [
        (Vector((0.0, 0.0, 0.0)), 0.25, 0.06, 0.0),
        (Vector((0.1, 0.95, 0.45)), 0.78, 0.18, 0.14),
        (Vector((0.25, 1.45, 1.35)), 1.08, 0.22, 0.20),
        (Vector((0.30, 0.55, 2.25)), 0.85, 0.16, 0.14),
        (Vector((0.20, 0.02, 2.65)), 0.30, 0.08, 0.08),
    ], 0.05, cols["Render"], mat_leaf_dry, tear_idx=2)
    build_leaf_blade_mesh("SM_PLANT12_CanopySkirtB", [
        (Vector((0.0, 0.0, 0.0)), 0.22, 0.06, -0.10),
        (Vector((-0.15, 0.85, 0.40)), 0.68, 0.15, -0.18),
        (Vector((-0.30, 1.15, 1.15)), 0.88, 0.18, -0.16),
        (Vector((-0.35, 0.25, 1.85)), 0.55, 0.12, -0.08),
    ], 0.05, cols["Render"], mat_leaf)
    lit_bm = bmesh.new()
    uv_lt = lit_bm.loops.layers.uv.new("UVMap")
    for idx, (ox, oz, yaw, sc) in enumerate([(-0.4, 0.1, 0.2, 1.0), (0.35, -0.25, -0.8, 0.85), (0.05, 0.45, 1.4, 0.72)]):
        temp = bmesh.new()
        bmesh.ops.create_grid(temp, x_segments=3, y_segments=4, size=0.45 * sc)
        for v in temp.verts:
            vx, vy = v.co.x, v.co.y
            rx = vx * math.cos(yaw) - vy * math.sin(yaw) + ox
            ry = vx * math.sin(yaw) + vy * math.cos(yaw) - oz
            v.co = Vector((rx, ry, 0.04 + 0.04 * abs(vx)))
        vmap = {v: lit_bm.verts.new(v.co) for v in temp.verts}
        for f in temp.faces:
            nf = lit_bm.faces.new([vmap[v] for v in f.verts])
            for lp in nf.loops:
                lp[uv_lt].uv = (lp.vert.co.x + 0.5, lp.vert.co.y + 0.5)
        temp.free()
    finalize_mesh(lit_bm, "SM_PLANT12_BoundaryLitter", cols["Render"], mat_leaf_dry, smooth=True)

    out_blend = OUT / "GroveFlora-HeroAndShelter.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(out_blend))
    print(f"Saved {out_blend}")


if __name__ == "__main__":
    build_all()
