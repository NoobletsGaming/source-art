"""Generate Life Oak textures and Blender 5.3 masters for First Steps Grove (TREE01-TREE10).

Run headless with Blender 5.3:
  /Applications/Blender.app/Contents/MacOS/Blender --background --python-exit-code 1 \
    --python resources/environment/woodland/life_oak/build_life_oak.py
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
# Procedural Tileable PBR Texture Suite (TREE08 + Moss + Canopy)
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


def _save_texture(name: str, pixels: np.ndarray, is_data: bool, size: int = 1024) -> bpy.types.Image:
    filepath = TEX / f"{name}.png"
    image = bpy.data.images.new(name, width=size, height=size, alpha=False, float_buffer=False)
    image.colorspace_settings.name = "Non-Color" if is_data else "sRGB"
    color = np.clip(pixels, 0.0, 1.0).astype("float32")
    # Convert authored sRGB tones to linear so Blender writes true bright PNG bytes on save().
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


def generate_textures(size: int = 1024) -> dict[str, list[bpy.types.Image]]:
    yy, xx = np.mgrid[0:size, 0:size] / float(size)

    # Seamless bark plates with continuous longitudinal grain along V (yy) and wrapped U (xx)
    warp_a = _tile_noise(xx, yy, 401, 5, 3) * 0.55 + _tile_noise(xx, yy, 402, 10, 5) * 0.25
    uwarp = xx + 0.016 * np.sin(2.0 * math.pi * yy) + 0.045 * (warp_a - 0.4)

    def furrow(freq_u: float, phase: float) -> np.ndarray:
        return np.cos(2.0 * math.pi * (uwarp * freq_u + phase + 0.05 * np.sin(2.0 * math.pi * yy + freq_u * 0.13)))

    haze = _tile_noise(xx, yy, 111, 8, 22)
    fleck = _tile_noise(xx, yy, 112, 36, 120)
    micro = _tile_noise(xx, yy, 113, 120, 320)

    # Broad bark set (TREE08 broad plates for AncientTrunk & large roots)
    broad_plate = furrow(9.0, 0.12)
    broad_furrow = np.clip((0.18 - broad_plate) / 1.18, 0.0, 1.0) ** 2.2
    broad_sec = np.clip((0.35 - furrow(23.0, 0.41)) / 1.35, 0.0, 1.0) ** 2.0
    broad_grain = furrow(67.0, 0.27)
    broad_h = 0.55 * (1.0 - broad_furrow) + 0.23 * (1.0 - broad_sec) + 0.12 * (haze - 0.5) + 0.06 * fleck + 0.04 * broad_grain
    broad_h = np.clip((broad_h - np.percentile(broad_h, 0.5)) / max(1e-5, np.percentile(broad_h, 99.5) - np.percentile(broad_h, 0.5)), 0.0, 1.0)
    # Warm grey-brown lit ridge, cooler muted cavities (matching art direction V05/first-steps-bend)
    ridge_col = np.array([0.66, 0.50, 0.37])
    cavity_col = np.array([0.34, 0.27, 0.23])
    tone_b = np.clip(0.65 * broad_h + 0.22 * (haze - 0.5) + 0.08 * (fleck - 0.5), 0.0, 1.0)
    broad_albedo = cavity_col[None, None, :] * (1.0 - tone_b[:, :, None]) + ridge_col[None, None, :] * tone_b[:, :, None]
    broad_normal = _height_to_normal_gl(broad_h, 4.6)
    broad_rough = np.clip(0.84 + 0.11 * broad_furrow + 0.04 * micro, 0.78, 0.98)

    # Near bark set (TREE08 fine longitudinal cracks & hand-worn variation)
    near_plate = furrow(15.0, 0.31)
    near_furrow = np.clip((0.24 - near_plate) / 1.24, 0.0, 1.0) ** 2.5
    near_sec = np.clip((0.40 - furrow(37.0, 0.19)) / 1.40, 0.0, 1.0) ** 2.1
    near_fiber = furrow(103.0, 0.55)
    near_h = 0.52 * (1.0 - near_furrow) + 0.24 * (1.0 - near_sec) + 0.12 * fleck + 0.07 * near_fiber + 0.05 * micro
    near_h = np.clip((near_h - np.percentile(near_h, 0.5)) / max(1e-5, np.percentile(near_h, 99.5) - np.percentile(near_h, 0.5)), 0.0, 1.0)
    near_ridge = np.array([0.70, 0.53, 0.39])
    near_cav = np.array([0.36, 0.28, 0.24])
    tone_n = np.clip(0.68 * near_h + 0.18 * (haze - 0.5) + 0.08 * (fleck - 0.5), 0.0, 1.0)
    near_albedo = near_cav[None, None, :] * (1.0 - tone_n[:, :, None]) + near_ridge[None, None, :] * tone_n[:, :, None]
    near_normal = _height_to_normal_gl(near_h, 4.2)
    near_rough = np.clip(0.80 + 0.13 * near_furrow + 0.04 * micro, 0.75, 0.97)

    # Woodland moss set
    m1 = _tile_noise(xx, yy, 201, 10, 10)
    m2 = _tile_noise(xx, yy, 202, 28, 28)
    m3 = _tile_noise(xx, yy, 203, 92, 92)
    moss_h = np.clip(0.45 * m1 + 0.35 * m2 + 0.20 * m3, 0.0, 1.0)
    moss_dark = np.array([0.31, 0.45, 0.17])
    moss_light = np.array([0.54, 0.68, 0.28])
    moss_albedo = moss_dark[None, None, :] * (1.0 - moss_h[:, :, None]) + moss_light[None, None, :] * moss_h[:, :, None]
    moss_normal = _height_to_normal_gl(moss_h, 3.2)
    moss_rough = np.clip(0.90 + 0.07 * (1.0 - moss_h), 0.86, 0.98)

    # Oak Canopy leaf mass texture
    c1 = _tile_noise(xx, yy, 301, 8, 8)
    c2 = _tile_noise(xx, yy, 302, 24, 24)
    c3 = _tile_noise(xx, yy, 303, 64, 64)
    canopy_h = np.clip(0.42 * c1 + 0.38 * c2 + 0.20 * c3, 0.0, 1.0)
    can_shade = np.array([0.25, 0.42, 0.17])
    can_sun = np.array([0.48, 0.65, 0.26])
    can_albedo = can_shade[None, None, :] * (1.0 - canopy_h[:, :, None]) + can_sun[None, None, :] * canopy_h[:, :, None]
    can_normal = _height_to_normal_gl(canopy_h, 2.6)
    can_rough = np.clip(0.82 + 0.10 * (1.0 - canopy_h), 0.76, 0.95)

    return {
        "M_LifeOakBarkBroad": [
            _save_texture("T_LifeOakBarkBroad_BaseColor", broad_albedo, False, size),
            _save_texture("T_LifeOakBarkBroad_NormalGL", broad_normal, True, size),
            _save_texture("T_LifeOakBarkBroad_Roughness", np.repeat(broad_rough[:, :, None], 3, axis=2), True, size),
        ],
        "M_LifeOakBarkNear": [
            _save_texture("T_LifeOakBarkNear_BaseColor", near_albedo, False, size),
            _save_texture("T_LifeOakBarkNear_NormalGL", near_normal, True, size),
            _save_texture("T_LifeOakBarkNear_Roughness", np.repeat(near_rough[:, :, None], 3, axis=2), True, size),
        ],
        "M_LifeOakMoss": [
            _save_texture("T_LifeOakMoss_BaseColor", moss_albedo, False, size),
            _save_texture("T_LifeOakMoss_NormalGL", moss_normal, True, size),
            _save_texture("T_LifeOakMoss_Roughness", np.repeat(moss_rough[:, :, None], 3, axis=2), True, size),
        ],
        "M_LifeOakCanopy": [
            _save_texture("T_LifeOakCanopy_BaseColor", can_albedo, False, size),
            _save_texture("T_LifeOakCanopy_NormalGL", can_normal, True, size),
            _save_texture("T_LifeOakCanopy_Roughness", np.repeat(can_rough[:, :, None], 3, axis=2), True, size),
        ],
    }


def make_pbr_material(name: str, maps: list[bpy.types.Image], normal_strength: float = 0.72, uv_repeat: float = 1.0) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nodes = mat.node_tree.nodes
    links = mat.node_tree.links
    shader = nodes.get("Principled BSDF")
    shader.inputs["Specular IOR Level"].default_value = 0.25

    tex_coord = nodes.new("ShaderNodeTexCoord")
    tex_coord.location = (-950, 0)
    mapping = nodes.new("ShaderNodeMapping")
    mapping.location = (-750, 0)
    mapping.inputs["Scale"].default_value = (uv_repeat, uv_repeat, 1.0)
    links.new(tex_coord.outputs["UV"], mapping.inputs["Vector"])

    img_albedo, img_normal, img_rough = maps
    n_alb = nodes.new("ShaderNodeTexImage")
    n_alb.image = img_albedo
    n_alb.location = (-500, 260)
    links.new(mapping.outputs["Vector"], n_alb.inputs["Vector"])
    links.new(n_alb.outputs["Color"], shader.inputs["Base Color"])

    n_nrm = nodes.new("ShaderNodeTexImage")
    n_nrm.image = img_normal
    n_nrm.location = (-500, -20)
    links.new(mapping.outputs["Vector"], n_nrm.inputs["Vector"])
    n_nmap = nodes.new("ShaderNodeNormalMap")
    n_nmap.inputs["Strength"].default_value = normal_strength
    n_nmap.location = (-220, -20)
    links.new(n_nrm.outputs["Color"], n_nmap.inputs["Color"])
    links.new(n_nmap.outputs["Normal"], shader.inputs["Normal"])

    n_rgh = nodes.new("ShaderNodeTexImage")
    n_rgh.image = img_rough
    n_rgh.location = (-500, -300)
    links.new(mapping.outputs["Vector"], n_rgh.inputs["Vector"])
    links.new(n_rgh.outputs["Color"], shader.inputs["Roughness"])
    return mat


def make_flat_material(name: str, rgba: tuple[float, float, float, float], roughness: float = 0.90) -> bpy.types.Material:
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    shader = mat.node_tree.nodes.get("Principled BSDF")
    shader.inputs["Base Color"].default_value = rgba
    shader.inputs["Roughness"].default_value = roughness
    shader.inputs["Specular IOR Level"].default_value = 0.22
    return mat


# ---------------------------------------------------------------------------
# Collection & Geometry Utilities
# ---------------------------------------------------------------------------
def reset_scene_with_collections() -> dict[str, bpy.types.Collection]:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.unit_settings.system = "METRIC"
    scene.unit_settings.scale_length = 1.0
    cols = {}
    for col_name in ("Render", "Collision", "Sockets", "Reference_Chibi_H"):
        col = bpy.data.collections.new(col_name)
        scene.collection.children.link(col)
        cols[col_name] = col
    cols["Reference_Chibi_H"].hide_render = True
    return cols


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


def add_chibi_reference(collection: bpy.types.Collection, godot_pos: Vector, mat: bpy.types.Material) -> bpy.types.Object:
    """Place a H=1.20 m, r=0.28 m Chibi gauge in Reference_Chibi_H (excluded from export)."""
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        cap_tris=False,
        segments=14,
        radius1=0.28,
        radius2=0.24,
        depth=1.20,
    )
    bmesh.ops.translate(bm, verts=bm.verts[:], vec=Vector((0.0, 0.0, 0.60)))
    obj = finalize_mesh(bm, "Chibi_H_1_20m", collection, mat, smooth=True)
    obj.location = v_g2b(godot_pos)
    return obj


def add_socket(collection: bpy.types.Collection, name: str, godot_pos: Vector) -> bpy.types.Object:
    empty = bpy.data.objects.new(name, None)
    empty.empty_display_type = "PLAIN_AXES"
    empty.empty_display_size = 0.22
    empty.location = v_g2b(godot_pos)
    collection.objects.link(empty)
    return empty


def build_closed_tube_godot(
    name: str,
    rings_godot: list[tuple[Vector, float, float, int]],
    collection: bpy.types.Collection,
    material: bpy.types.Material | None,
    uv_scale: float = 0.35,
    flute_amp: float = 0.0,
    flute_freq: int = 7,
    flute_phase: float = 0.0,
    flat_top_y: bool = False,
) -> bpy.types.Object:
    """Create a swept elliptical tube along Godot centerline rings=(center_g, rx, ry, segs)."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    segs = rings_godot[0][3]
    ring_verts: list[list[bmesh.types.BMVert]] = []
    arc_v = 0.0
    prev_c: Vector | None = None
    prev_side: Vector | None = None

    for r_idx, (center_g, rx, ry, _segs) in enumerate(rings_godot):
        if prev_c is not None:
            arc_v += (center_g - prev_c).length
        prev_c = center_g
        if r_idx == 0:
            tan = (rings_godot[1][0] - center_g).normalized()
        elif r_idx == len(rings_godot) - 1:
            tan = (center_g - rings_godot[-2][0]).normalized()
        else:
            tan = (rings_godot[r_idx + 1][0] - rings_godot[r_idx - 1][0]).normalized()
        if prev_side is None:
            up_ref = Vector((0.0, 0.0, 1.0)) if abs(tan.y) > 0.75 else Vector((0.0, 1.0, 0.0))
            side = tan.cross(up_ref).normalized()
        else:
            # Parallel-transport previous side axis orthogonal to new tangent to prevent twisting/pinching
            proj = prev_side - tan * prev_side.dot(tan)
            side = proj.normalized() if proj.length_squared > 1e-6 else prev_side
        up_axis = side.cross(tan).normalized()
        prev_side = side

        verts = []
        for s in range(segs):
            ang = 2.0 * math.pi * (s / float(segs))
            ca = math.cos(ang)
            sa = math.sin(ang)
            flute = 1.0 + flute_amp * math.sin(ang * flute_freq + flute_phase + arc_v * 0.14)
            dx = ca * rx * flute
            dy = sa * ry * flute
            if flat_top_y and sa > 0.45:
                # Flatten top crest smoothly for walkable wood/moss deck
                dy = min(dy, ry * 0.72)
            p_g = center_g + side * dx + up_axis * dy
            v = bm.verts.new(v_g2b(p_g))
            verts.append(v)
        ring_verts.append(verts)

    bm.verts.ensure_lookup_table()
    ring_v_coords = []
    cum_v = 0.0
    for r_idx in range(len(rings_godot)):
        if r_idx > 0:
            cum_v += (rings_godot[r_idx][0] - rings_godot[r_idx - 1][0]).length * uv_scale
        ring_v_coords.append(cum_v)

    for r_idx in range(len(ring_verts) - 1):
        r0 = ring_verts[r_idx]
        r1 = ring_verts[r_idx + 1]
        v0 = ring_v_coords[r_idx]
        v1 = ring_v_coords[r_idx + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            u0 = (s / float(segs)) * 2.0
            u1 = ((s + 1) / float(segs)) * 2.0
            face = bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
            uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
            for loop, uv in zip(face.loops, uvs):
                loop[uv_layer].uv = uv

    # Cap ends cleanly
    c_start = bm.verts.new(v_g2b(rings_godot[0][0]))
    c_end = bm.verts.new(v_g2b(rings_godot[-1][0]))
    for s in range(segs):
        sn = (s + 1) % segs
        f0 = bm.faces.new((c_start, ring_verts[0][sn], ring_verts[0][s]))
        for lp in f0.loops:
            lp[uv_layer].uv = (0.5, 0.0)
        f1 = bm.faces.new((c_end, ring_verts[-1][s], ring_verts[-1][sn]))
        for lp in f1.loops:
            lp[uv_layer].uv = (0.5, ring_v_coords[-1])

    return finalize_mesh(bm, name, collection, material, smooth=True)


def add_beveled_box_godot(
    bm: bmesh.types.BMesh,
    uv_layer,
    center_g: Vector,
    size_g: Vector,
    bevel_r: float = 0.03,
    uv_scale: float = 0.65,
    warp_noise: float = 0.0,
) -> None:
    """Append a box (centered at Godot center_g, size_g) in Blender coords into bmesh with cubic UVs."""
    temp = bmesh.new()
    bmesh.ops.create_cube(temp, size=1.0)
    bmesh.ops.scale(temp, vec=Vector((size_g.x, size_g.z, size_g.y)), verts=temp.verts[:])
    if bevel_r > 0.002:
        bmesh.ops.bevel(
            temp,
            geom=temp.edges[:],
            offset=min(bevel_r, min(size_g.x, size_g.y, size_g.z) * 0.35),
            segments=2,
            affect="EDGES",
            clamp_overlap=True,
        )
    if warp_noise > 0.0:
        for v in temp.verts:
            v.co.x += warp_noise * math.sin(v.co.z * 2.1 + v.co.y * 1.4)
            v.co.y += warp_noise * math.cos(v.co.z * 1.9 + v.co.x * 1.5)
    bmesh.ops.translate(temp, verts=temp.verts[:], vec=v_g2b(center_g))

    vert_map = {}
    for v in temp.verts:
        vert_map[v] = bm.verts.new(v.co)
    for f in temp.faces:
        new_f = bm.faces.new([vert_map[v] for v in f.verts])
        n = f.normal
        ax = max((abs(n.x), 0), (abs(n.y), 1), (abs(n.z), 2))[1]
        for lp in new_f.loops:
            co = lp.vert.co
            if ax == 2:
                lp[uv_layer].uv = (co.x * uv_scale, co.y * uv_scale)
            elif ax == 0:
                lp[uv_layer].uv = (co.y * uv_scale, co.z * uv_scale)
            else:
                lp[uv_layer].uv = (co.x * uv_scale, co.z * uv_scale)
    temp.free()


def build_ribbon_mesh_godot(
    name: str,
    pts_g: list[Vector],
    width: float,
    thickness_top: float,
    thickness_bot: float,
    collection: bpy.types.Collection,
    material: bpy.types.Material | None,
    uv_scale: float = 0.50,
    is_collision: bool = False,
) -> bpy.types.Object:
    """Build a solid, closed, smooth walkable root bridge or ridge along pts_g (top surface EXACT at pts_g.y)."""
    bm = bmesh.new()
    uv_layer = bm.loops.layers.uv.new("UVMap")
    hw = width * 0.5
    bw = hw * (0.86 if is_collision else 0.90)
    rings: list[list[bmesh.types.BMVert]] = []
    arc_v = [0.0]
    for i, p in enumerate(pts_g):
        if i > 0:
            arc_v.append(arc_v[-1] + (p - pts_g[i - 1]).length * uv_scale)
        if i == 0:
            fwd = (pts_g[1] - p)
        elif i == len(pts_g) - 1:
            fwd = (p - pts_g[-2])
        else:
            fwd = (pts_g[i + 1] - pts_g[i - 1])
        fwd_xz = Vector((fwd.x, 0.0, fwd.z)).normalized()
        right = fwd_xz.cross(Vector((0.0, 1.0, 0.0))).normalized()

        # 6-point closed cross-section: flat wide walking top, rounded bark flanks, curved woody soffit
        profile_offsets = [
            right * (-hw) + Vector((0.0, -0.02, 0.0)),           # 0 top-left bevel
            right * (-hw * 0.72),                                # 1 flat top-left
            right * (hw * 0.72),                                 # 2 flat top-right
            right * (hw) + Vector((0.0, -0.02, 0.0)),            # 3 top-right bevel
            right * (bw) + Vector((0.0, -thickness_top, 0.0)),   # 4 lower-right wall
            right * (bw * 0.45) + Vector((0.0, -thickness_bot, 0.0)),  # 5 soffit right
            right * (-bw * 0.45) + Vector((0.0, -thickness_bot, 0.0)), # 6 soffit left
            right * (-bw) + Vector((0.0, -thickness_top, 0.0)),  # 7 lower-left wall
        ]
        ring = [bm.verts.new(v_g2b(p + off)) for off in profile_offsets]
        rings.append(ring)

    n_prof = len(rings[0])
    for i in range(len(rings) - 1):
        r0 = rings[i]
        r1 = rings[i + 1]
        v0 = arc_v[i]
        v1 = arc_v[i + 1]
        for s in range(n_prof):
            sn = (s + 1) % n_prof
            u0 = s / float(n_prof)
            u1 = (s + 1) / float(n_prof)
            f = bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
            for lp, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                lp[uv_layer].uv = uv

    # Cap ends cleanly
    f_start = bm.faces.new(list(reversed(rings[0])))
    for lp in f_start.loops:
        lp[uv_layer].uv = (0.5, 0.0)
    f_end = bm.faces.new(rings[-1])
    for lp in f_end.loops:
        lp[uv_layer].uv = (0.5, arc_v[-1])

    return finalize_mesh(bm, name, collection, material, smooth=not is_collision)


# ---------------------------------------------------------------------------
# Build Master 1: LifeOak-CanopyAndTrunk.blend (TREE01, TREE02, TREE03, TREE10)
# ---------------------------------------------------------------------------
def build_canopy_and_trunk() -> None:
    cols = reset_scene_with_collections()
    maps = generate_textures(1024)
    mat_bark = make_pbr_material("M_LifeOakBarkBroad", maps["M_LifeOakBarkBroad"], normal_strength=0.78, uv_repeat=1.0)
    mat_canopy = make_pbr_material("M_LifeOakCanopy", maps["M_LifeOakCanopy"], normal_strength=0.60, uv_repeat=1.5)
    mat_distant = make_flat_material("M_LifeOakDistant", (0.31, 0.36, 0.33, 1.0), roughness=0.95)
    mat_ref = make_flat_material("M_ReferenceChibi", (0.85, 0.55, 0.35, 1.0), roughness=0.70)

    # Chibi H=1.20m gauge near south skirt of trunk
    add_chibi_reference(cols["Reference_Chibi_H"], Vector((0.0, 0.0, 20.0)), mat_ref)

    # TREE01: Ancient Trunk (centered at local origin = Station M (2.0, 1.5, -37.0))
    # 40 H base flare, fluted bark, asymmetric V-fork leaders (open title sky on W side)
    trunk_bm = bmesh.new()
    uv_t = trunk_bm.loops.layers.uv.new("UVMap")
    height_steps = 16
    segs = 28
    rings = []
    for h_i in range(height_steps):
        t = h_i / float(height_steps - 1)
        y_g = -1.2 + t * 44.0
        # Waist tapers from 19.5m base flare to 12.2m mid waist then flares into split zone
        r_base = 17.8 * ((1.0 - t) ** 1.45) + 12.2
        if t > 0.65:
            r_base += (t - 0.65) * 6.5
        ring = []
        for s in range(segs):
            ang = 2.0 * math.pi * (s / float(segs))
            # South quadrant faces K/L (z_g > 0 -> ang ~ pi/2 or cos/sin: use gx=r*cos, gz=r*sin)
            gx = math.cos(ang) * r_base
            gz = math.sin(ang) * r_base
            # Concave south pocket keeping world Z = -17 (local +20) & K(-7, +25) comfortably clear!
            if gz > 0.0:
                pocket = math.exp(-((gx + 1.5) / 11.0) ** 2) * (gz / max(1.0, r_base))
                flattening = 1.0 - 0.24 * pocket * (1.0 - 0.5 * t)
                gx *= flattening
                gz *= flattening
            else:
                # Bold outer root flares on W/NW/N/NE
                flare = 1.0 + 0.22 * math.exp(-((t * 3.2) ** 2)) * (0.5 + 0.5 * math.sin(ang * 5.0 + 0.4))
                gx *= flare
                gz *= flare
            # Sculpted bark flutes around trunk
            flute = 1.0 + 0.055 * math.sin(ang * 9.0 + t * 3.1) + 0.03 * math.cos(ang * 14.0 - t * 2.2)
            ring.append(trunk_bm.verts.new(g2b(gx * flute, y_g, gz * flute)))
        rings.append((ring, t * 4.5))

    for i in range(len(rings) - 1):
        r0, v0 = rings[i]
        r1, v1 = rings[i + 1]
        for s in range(segs):
            sn = (s + 1) % segs
            u0 = (s / float(segs)) * 4.0
            u1 = ((s + 1) / float(segs)) * 4.0
            f = trunk_bm.faces.new((r0[s], r0[sn], r1[sn], r1[s]))
            for lp, uv in zip(f.loops, [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]):
                lp[uv_t].uv = uv
    c_bot = trunk_bm.verts.new(g2b(0.0, -1.2, 0.0))
    c_top = trunk_bm.verts.new(g2b(0.0, 42.8, 0.0))
    for s in range(segs):
        sn = (s + 1) % segs
        trunk_bm.faces.new((c_bot, rings[0][0][sn], rings[0][0][s]))
        trunk_bm.faces.new((c_top, rings[-1][0][s], rings[-1][0][sn]))

    # Two asymmetric ascending leaders framing the sky fork (visual + coarse core)
    leader_west = [
        (Vector((-4.0, 34.0, 0.0)), 8.2, 8.2, 16),
        (Vector((-10.5, 43.0, 2.0)), 6.6, 6.6, 16),
        (Vector((-16.5, 53.0, 3.0)), 4.6, 4.6, 16),
        (Vector((-21.0, 61.0, 1.5)), 2.5, 2.5, 16),
    ]
    leader_east = [
        (Vector((4.5, 34.0, -1.0)), 6.8, 6.8, 16),
        (Vector((10.0, 42.5, -1.5)), 5.0, 5.0, 16),
        (Vector((14.5, 51.0, 0.5)), 3.2, 3.2, 16),
        (Vector((18.0, 57.5, 1.0)), 1.6, 1.6, 16),
    ]
    finalize_mesh(trunk_bm, "SM_LifeOak_AncientTrunk", cols["Render"], mat_bark, smooth=True)
    build_closed_tube_godot("SM_LifeOak_LeaderWest", leader_west, cols["Render"], mat_bark, uv_scale=0.12, flute_amp=0.06, flute_freq=6)
    build_closed_tube_godot("SM_LifeOak_LeaderEast", leader_east, cols["Render"], mat_bark, uv_scale=0.12, flute_amp=0.06, flute_freq=6)

    # Coarse barrel collision for AncientTrunk (smooth closed cylinder, r=17.0, safely clear of K/L)
    col_bm = bmesh.new()
    bmesh.ops.create_cone(col_bm, cap_ends=True, cap_tris=False, segments=20, radius1=16.5, radius2=13.0, depth=46.0)
    bmesh.ops.translate(col_bm, verts=col_bm.verts[:], vec=Vector((0.0, 0.0, 22.0)))
    finalize_mesh(col_bm, "COL_LifeOak_AncientTrunk", cols["Collision"], None, smooth=False)

    # TREE02: Crown Lobes & Title-Sky Cutout (3 unequal leaf masses leaving clear sky window on west/left of fork)
    canopy_specs = [
        ("SM_LifeOak_CrownLobeWest", Vector((-26.0, 56.0, 4.0)), Vector((15.5, 11.0, 13.5)), 101),
        ("SM_LifeOak_CrownLobeEast", Vector((19.5, 51.0, 1.5)), Vector((14.5, 10.5, 13.5)), 102),
        ("SM_LifeOak_CrownLobeNorth", Vector((2.5, 63.0, -11.5)), Vector((19.0, 12.0, 15.5)), 103),
    ]
    for lobe_name, pos_g, rad_g, seed in canopy_specs:
        bm = bmesh.new()
        uv_l = bm.loops.layers.uv.new("UVMap")
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0)
        rng = np.random.default_rng(seed)
        for v in bm.verts:
            p = Vector((v.co.x, v.co.z, -v.co.y))
            lobe_bump = 1.0 + 0.14 * math.sin(p.x * 3.7 + seed) * math.cos(p.z * 3.1) + 0.08 * (rng.random() - 0.5)
            # Flatten bottom slightly for layered oak bough silhouette
            if p.y < 0.0:
                p.y *= 0.65
            v.co = g2b(p.x * rad_g.x * lobe_bump, p.y * rad_g.y * lobe_bump, p.z * rad_g.z * lobe_bump) + v_g2b(pos_g)
        for f in bm.faces:
            for lp in f.loops:
                lp[uv_l].uv = (lp.vert.co.x * 0.06, lp.vert.co.y * 0.06 + lp.vert.co.z * 0.06)
        finalize_mesh(bm, lobe_name, cols["Render"], mat_canopy, smooth=True)

    # TREE03: Low Tassel Limb (local to Station M (2.0, 1.5, -37.0); spans east/south over I(14,0) -> local (+14.5, +9.8, +38.5))
    tassel_rings = [
        (Vector((2.5, 14.8, 2.0)), 2.20, 1.90, 16),
        (Vector((6.8, 12.8, 12.0)), 1.55, 1.35, 16),
        (Vector((10.5, 11.4, 22.0)), 1.05, 0.92, 16),
        (Vector((13.0, 10.4, 31.0)), 0.72, 0.65, 16),
        (Vector((14.6, 9.6, 38.8)), 0.36, 0.32, 16),
    ]
    build_closed_tube_godot("SM_LifeOak_LowTasselLimb", tassel_rings, cols["Render"], mat_bark, uv_scale=0.30, flute_amp=0.05, flute_freq=6)
    add_socket(cols["Sockets"], "Socket_LowTasselTip", Vector((14.6, 9.2, 38.5)))

    # TREE10: Distant Trunks (3 distinct perimeter bark silhouettes, centered at origin)
    distant_specs = [
        ("SM_LifeOak_DistantTrunkA", 4.2, 36.0, 0.25, 3.0),
        ("SM_LifeOak_DistantTrunkB", 3.6, 32.0, -0.35, -2.5),
        ("SM_LifeOak_DistantTrunkC", 4.6, 22.0, 0.40, 2.2),
    ]
    for d_name, r_bot, h_d, lean_x, sway_z in distant_specs:
        d_rings = []
        steps = 8
        for i in range(steps):
            t = i / float(steps - 1)
            center = Vector((math.sin(t * 1.4) * lean_x * 4.0, t * h_d, math.sin(t * 2.0) * sway_z * 0.4))
            rad = r_bot * (1.0 - 0.32 * t + 0.16 * ((1.0 - t) ** 3))
            d_rings.append((center, rad, rad * 0.92, 14))
        build_closed_tube_godot(d_name, d_rings, cols["Render"], mat_distant, uv_scale=0.15, flute_amp=0.04, flute_freq=5)

    out_blend = OUT / "LifeOak-CanopyAndTrunk.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(out_blend))
    print(f"Saved {out_blend}")


# ---------------------------------------------------------------------------
# Build Master 2: LifeOak-RootsAndClimb.blend (TREE04, 05, 06, 07, 09 + Ramps)
# ---------------------------------------------------------------------------
def build_roots_and_climb() -> None:
    cols = reset_scene_with_collections()
    maps = generate_textures(1024)
    mat_bark_broad = make_pbr_material("M_LifeOakBarkBroad", maps["M_LifeOakBarkBroad"], normal_strength=0.72, uv_repeat=1.0)
    mat_bark_near = make_pbr_material("M_LifeOakBarkNear", maps["M_LifeOakBarkNear"], normal_strength=0.68, uv_repeat=1.0)
    mat_moss = make_pbr_material("M_LifeOakMoss", maps["M_LifeOakMoss"], normal_strength=0.58, uv_repeat=1.2)
    mat_vein = make_flat_material("M_LifeOakVeinWarm", (0.76, 0.56, 0.28, 1.0), roughness=0.65)
    mat_ref = make_flat_material("M_ReferenceChibi", (0.85, 0.55, 0.35, 1.0), roughness=0.70)

    # Chibi H=1.20m gauge at climb apron foot (+Z face)
    add_chibi_reference(cols["Reference_Chibi_H"], Vector((0.0, 0.0, 3.4)), mat_ref)

    # 1. TREE04: Crest & Arch (C -> E -> J, centered at E_xz = (-5, 0, 13))
    bridge_pts = [
        Vector((-2.0, 3.50, 17.0)),  # C (-7, 3.5, 30)
        Vector((-1.4, 4.18, 11.5)),
        Vector((-0.8, 4.68, 6.0)),
        Vector((0.0, 5.00, 0.0)),    # E (-5, 5.0, 13) crest over Y=0.90 floor -> >=3.4m underpass
        Vector((1.2, 4.35, -5.5)),
        Vector((3.0, 3.18, -11.2)),
        Vector((5.0, 2.00, -17.0)),  # J (0, 2.0, -4)
    ]
    # Separate moss tread shell (top walkable crest) + woody walls/soffit shell + matched collision
    build_ribbon_mesh_godot("SM_LifeOak_CrestTreadMoss", bridge_pts, 3.6, 0.16, 0.20, cols["Render"], mat_moss, uv_scale=0.55, is_collision=False)
    soffit_pts = [p - Vector((0.0, 0.12, 0.0)) for p in bridge_pts]
    build_ribbon_mesh_godot("SM_LifeOak_CrestRootSoffit", soffit_pts, 3.45, 0.38, 0.54, cols["Render"], mat_bark_broad, uv_scale=0.38, is_collision=False)
    build_ribbon_mesh_godot("COL_LifeOak_CrestAndArch", bridge_pts, 3.6, 0.35, 0.58, cols["Collision"], None, is_collision=True)

    # Root origin tail tapering north from J toward M
    tail_rings = [
        (Vector((5.0, 1.80, -17.0)), 1.35, 0.72, 12),
        (Vector((4.2, 2.15, -24.5)), 1.05, 0.65, 12),
        (Vector((3.5, 2.55, -32.0)), 0.65, 0.52, 12),
    ]
    build_closed_tube_godot("SM_LifeOak_BridgeOriginTail", tail_rings, cols["Render"], mat_bark_broad, uv_scale=0.35, flute_amp=0.05)

    # 2. TREE05: Sheltering Buttresses (handed West & East pieces framing K/L cleanly)
    west_rings = [
        (Vector((-10.5, 3.3, -13.0)), 1.8, 1.5, 14),
        (Vector((-8.8, 4.1, -18.0)), 1.9, 1.7, 14),
        (Vector((-6.5, 4.9, -23.5)), 2.2, 2.1, 14),
    ]
    east_rings = [
        (Vector((6.2, 2.9, -14.5)), 1.7, 1.4, 14),
        (Vector((7.4, 3.8, -19.5)), 1.8, 1.6, 14),
        (Vector((8.5, 4.7, -24.5)), 2.1, 2.0, 14),
    ]
    build_closed_tube_godot("SM_LifeOak_ButtressWest", west_rings, cols["Render"], mat_bark_broad, uv_scale=0.32, flute_amp=0.06, flat_top_y=True)
    build_closed_tube_godot("COL_LifeOak_ButtressWest", west_rings, cols["Collision"], None, flute_amp=0.02, flat_top_y=True)
    build_closed_tube_godot("SM_LifeOak_ButtressEast", east_rings, cols["Render"], mat_bark_broad, uv_scale=0.32, flute_amp=0.06, flat_top_y=True)
    build_closed_tube_godot("COL_LifeOak_ButtressEast", east_rings, cols["Collision"], None, flute_amp=0.02, flat_top_y=True)

    # 3. TREE06: Water Root (M east flank out toward pool edge I/H without blocking trail) + separate vein strip
    water_pts = [
        Vector((12.5, 3.2, -22.0)),
        Vector((15.5, 2.45, -14.0)),
        Vector((17.5, 1.90, -6.0)),
        Vector((17.2, 1.25, 0.5)),
        Vector((16.5, 0.75, 6.2)),
    ]
    build_ribbon_mesh_godot("SM_LifeOak_WaterRoot", water_pts, 2.1, 0.65, 1.05, cols["Render"], mat_bark_broad, uv_scale=0.40, is_collision=False)
    build_ribbon_mesh_godot("COL_LifeOak_WaterRoot", water_pts, 2.0, 0.65, 1.05, cols["Collision"], None, is_collision=True)
    # Recessed vein strip nested lightly along top center of WaterRoot
    vein_pts = [p + Vector((0.0, 0.02, 0.0)) for p in water_pts]
    build_ribbon_mesh_godot("SM_LifeOak_WaterRootVein", vein_pts, 0.16, 0.04, 0.06, cols["Render"], mat_vein, uv_scale=0.60, is_collision=False)

    # 4. TREE07: Bark Climb Corner (local origin = apron Y=4.30m, placed at (-23.0, 4.30, 1.0))
    # Exact Step 1 dimensions: OUTER_HALF = 2.38, CORE_HALF = 2.30, BODY_HEIGHT = 3.70
    climb_bm = bmesh.new()
    uv_c = climb_bm.loops.layers.uv.new("UVMap")
    # Fluted core body (4.60 x 3.60 x 4.60) + rounded corner shoulder at -X/+Z
    add_beveled_box_godot(climb_bm, uv_c, Vector((0.0, 1.80, 0.0)), Vector((4.60, 3.60, 4.60)), bevel_r=0.22, uv_scale=0.48, warp_noise=0.025)
    # Rounded organic corner pillar spanning -X/+Z so Chibi sees wood wrapping around the bend
    corner_rings = [
        (Vector((-2.16, 0.05, 2.16)), 0.30, 0.30, 12),
        (Vector((-2.16, 1.25, 2.16)), 0.28, 0.28, 12),
        (Vector((-2.16, 2.45, 2.16)), 0.27, 0.27, 12),
        (Vector((-2.16, 3.58, 2.16)), 0.25, 0.25, 12),
    ]
    finalize_mesh(climb_bm, "SM_LifeOak_ClimbCore", cols["Render"], mat_bark_near, smooth=True)
    build_closed_tube_godot("SM_LifeOak_ClimbCornerRib", corner_rings, cols["Render"], mat_bark_near, uv_scale=0.65, flute_amp=0.03)

    # Sculpted Summit Deck (+0.62, 3.65, -0.42), size (6.00, 0.12, 5.60) matching flush -X=-2.38 & +Z=+2.38
    deck_bm = bmesh.new()
    uv_dk = deck_bm.loops.layers.uv.new("UVMap")
    add_beveled_box_godot(deck_bm, uv_dk, Vector((0.62, 3.64, -0.42)), Vector((6.00, 0.14, 5.60)), bevel_r=0.04, uv_scale=0.45)
    finalize_mesh(deck_bm, "SM_LifeOak_ClimbSummitDeck", cols["Render"], mat_bark_near, smooth=True)

    # Carved Bare-Wood Hand-Width Grip Lips (aligned millimeter-accurate to BarkClimbCorner colliders!)
    lip_bm = bmesh.new()
    uv_lp = lip_bm.loops.layers.uv.new("UVMap")
    # Approach face (+Z, flush at z=+2.38 -> center_z = 2.38 - 0.08 = 2.30)
    lip_specs = [
        ("ApproachFoot_R0", Vector((-0.30, 0.34 - 0.07, 2.30)), Vector((1.60, 0.14, 0.20))),
        ("ApproachHold_R0_Main", Vector((0.00, 0.78 - 0.07, 2.30)), Vector((2.40, 0.14, 0.22))),
        ("ApproachHold_R1_Step", Vector((-0.70, 1.14 - 0.07, 2.30)), Vector((1.70, 0.14, 0.22))),
        ("ApproachHold_R2_Approach", Vector((-1.05, 1.92 - 0.07, 2.30)), Vector((0.64, 0.14, 0.22))),
        ("ApproachHold_R2_Corner", Vector((-1.97, 1.92 - 0.07, 2.30)), Vector((0.82, 0.14, 0.22))),
        # West Side face (-X, flush at x=-2.38 -> center_x = -2.38 + 0.08 = -2.30)
        ("SideFoot_R1", Vector((-2.30, 1.14 - 0.07, 1.60)), Vector((0.20, 0.14, 1.40))),
        ("SideHold_R2_Corner", Vector((-2.30, 1.92 - 0.07, 1.94)), Vector((0.22, 0.14, 0.88))),
        ("SideHold_R3_Offset", Vector((-2.30, 2.70 - 0.07, 1.45)), Vector((0.22, 0.14, 0.72))),
        ("SideHold_R3_Mid", Vector((-2.30, 2.70 - 0.07, 0.58)), Vector((0.22, 0.14, 0.76))),
        ("SideHold_R4_Top", Vector((-2.30, 3.50 - 0.07, 0.95)), Vector((0.22, 0.14, 1.50))),
    ]
    for _lname, c_g, s_g in lip_specs:
        add_beveled_box_godot(lip_bm, uv_lp, c_g, s_g, bevel_r=0.032, uv_scale=0.80)
    finalize_mesh(lip_bm, "SM_LifeOak_ClimbLedgeLips", cols["Render"], mat_bark_near, smooth=True)

    # Moss fringes stopping cleanly JUST BEFORE the grip edge (leaving bare wood visible at lips)
    moss_fringe_bm = bmesh.new()
    uv_mf = moss_fringe_bm.loops.layers.uv.new("UVMap")
    add_beveled_box_godot(moss_fringe_bm, uv_mf, Vector((-0.60, 3.71, -1.80)), Vector((3.80, 0.05, 1.60)), bevel_r=0.02, uv_scale=0.70, warp_noise=0.03)
    add_beveled_box_godot(moss_fringe_bm, uv_mf, Vector((1.20, 3.71, 1.30)), Vector((2.60, 0.05, 1.50)), bevel_r=0.02, uv_scale=0.70, warp_noise=0.03)
    add_beveled_box_godot(moss_fringe_bm, uv_mf, Vector((0.55, 0.42, 2.34)), Vector((1.10, 0.12, 0.14)), bevel_r=0.03, uv_scale=0.80, warp_noise=0.02)
    finalize_mesh(moss_fringe_bm, "SM_LifeOak_ClimbMossFringe", cols["Render"], mat_moss, smooth=True)

    # Sockets for Climb Corner
    add_socket(cols["Sockets"], "Socket_Summit", Vector((0.0, 3.70, 0.0)))
    add_socket(cols["Sockets"], "Socket_Corner", Vector((-2.38, 1.92, 2.38)))
    add_socket(cols["Sockets"], "Socket_R0", Vector((0.0, 0.78, 2.38)))
    add_socket(cols["Sockets"], "Socket_R1", Vector((-0.40, 1.14, 2.38)))
    add_socket(cols["Sockets"], "Socket_R2_Corner", Vector((-1.96, 1.92, 2.38)))
    add_socket(cols["Sockets"], "Socket_R3", Vector((-2.38, 2.70, 1.35)))
    add_socket(cols["Sockets"], "Socket_R4", Vector((-2.38, 3.50, 0.85)))

    # Approach Ramp (F(-20, 2.0, 16) -> ClimbApron(-21.8, 4.30, 6.4)) & Fall-Catch ClimbApron (around F/G base Y=4.30)
    ramp_pts = [
        Vector((-20.0, 2.00, 16.0)),
        Vector((-20.6, 2.75, 12.8)),
        Vector((-21.2, 3.55, 9.6)),
        Vector((-21.8, 4.30, 6.4)),
    ]
    build_ribbon_mesh_godot("SM_LifeOak_ApproachRampF", ramp_pts, 3.8, 0.42, 0.70, cols["Render"], mat_bark_near, uv_scale=0.45, is_collision=False)
    build_ribbon_mesh_godot("COL_LifeOak_ApproachRampF", ramp_pts, 3.8, 0.42, 0.70, cols["Collision"], None, is_collision=True)

    # ClimbApron at Y=4.30 wrapping south & west of BarkClimbCorner (-23.0, 4.30, 1.0)
    # Local to Apron center (-23.0, 4.30, 1.0) rotated 0.20 rad: cover approach (+Z <= 5.6) & west (-X >= -5.4) seamlessly
    apron_bm = bmesh.new()
    uv_ap = apron_bm.loops.layers.uv.new("UVMap")
    add_beveled_box_godot(apron_bm, uv_ap, Vector((-0.8, -0.35, 3.9)), Vector((7.6, 0.70, 3.4)), bevel_r=0.08, uv_scale=0.42)
    add_beveled_box_godot(apron_bm, uv_ap, Vector((-3.9, -0.35, 0.5)), Vector((3.2, 0.70, 6.8)), bevel_r=0.08, uv_scale=0.42)
    finalize_mesh(apron_bm, "SM_LifeOak_ClimbApron", cols["Render"], mat_bark_broad, smooth=True)

    apron_col_bm = bmesh.new()
    uv_ac = apron_col_bm.loops.layers.uv.new("UVMap")
    add_beveled_box_godot(apron_col_bm, uv_ac, Vector((-0.8, -0.35, 3.9)), Vector((7.6, 0.70, 3.4)), bevel_r=0.0, uv_scale=0.42)
    add_beveled_box_godot(apron_col_bm, uv_ac, Vector((-3.9, -0.35, 0.5)), Vector((3.2, 0.70, 6.8)), bevel_r=0.0, uv_scale=0.42)
    finalize_mesh(apron_col_bm, "COL_LifeOak_ClimbApron", cols["Collision"], None, smooth=False)

    # Walkable Return Ridge (G(-23, 8.0, 1) -> E(-5, 5.0, 13)) centered at world origin (or E)
    return_pts = [
        Vector((-21.2, 8.00, 2.2)),
        Vector((-15.8, 7.00, 5.8)),
        Vector((-10.2, 6.00, 9.5)),
        Vector((-5.0, 5.00, 13.0)),
    ]
    build_ribbon_mesh_godot("SM_LifeOak_ReturnRidgeGtoE", return_pts, 3.4, 0.35, 0.65, cols["Render"], mat_moss, uv_scale=0.50, is_collision=False)
    build_ribbon_mesh_godot("SM_LifeOak_ReturnRidgeSoffit", [p - Vector((0.0, 0.14, 0.0)) for p in return_pts], 3.15, 0.36, 0.58, cols["Render"], mat_bark_broad, uv_scale=0.40, is_collision=False)
    build_ribbon_mesh_godot("COL_LifeOak_ReturnRidgeGtoE", return_pts, 3.4, 0.38, 0.65, cols["Collision"], None, is_collision=True)

    # 5. TREE09: Shelf Cap Moss (visual-only cushions with worn low center and thicker rim at E & G)
    def build_shelf_moss_ring(name: str, rx: float, rz: float, h: float) -> None:
        bm = bmesh.new()
        uv_m = bm.loops.layers.uv.new("UVMap")
        ring_segs = 18
        inner_r = 0.68
        v_in, v_out, v_bot = [], [], []
        for s in range(ring_segs):
            a = 2.0 * math.pi * (s / float(ring_segs))
            ca, sa = math.cos(a), math.sin(a)
            wobble = 1.0 + 0.12 * math.sin(a * 3.0) + 0.07 * math.cos(a * 5.0)
            v_in.append(bm.verts.new(g2b(ca * rx * inner_r, 0.008, sa * rz * inner_r)))
            v_out.append(bm.verts.new(g2b(ca * rx * wobble, h, sa * rz * wobble)))
            v_bot.append(bm.verts.new(g2b(ca * rx * wobble * 1.04, -0.04, sa * rz * wobble * 1.04)))
        for s in range(ring_segs):
            sn = (s + 1) % ring_segs
            u0, u1 = s / float(ring_segs), (s + 1) / float(ring_segs)
            f_top = bm.faces.new((v_in[s], v_in[sn], v_out[sn], v_out[s]))
            for lp, uv in zip(f_top.loops, [(u0, 0.0), (u1, 0.0), (u1, 1.0), (u0, 1.0)]):
                lp[uv_m].uv = uv
            f_rim = bm.faces.new((v_out[s], v_out[sn], v_bot[sn], v_bot[s]))
            for lp, uv in zip(f_rim.loops, [(u0, 1.0), (u1, 1.0), (u1, 1.4), (u0, 1.4)]):
                lp[uv_m].uv = uv
        finalize_mesh(bm, name, cols["Render"], mat_moss, smooth=True)

    build_shelf_moss_ring("SM_LifeOak_ShelfCapMossE", 2.05, 2.25, 0.12)
    build_shelf_moss_ring("SM_LifeOak_ShelfCapMossG", 2.45, 2.45, 0.14)

    out_blend = OUT / "LifeOak-RootsAndClimb.blend"
    bpy.ops.wm.save_as_mainfile(filepath=str(out_blend))
    print(f"Saved {out_blend}")


def main() -> None:
    build_canopy_and_trunk()
    build_roots_and_climb()
    print("Life Oak Blender 5.3 masters built cleanly.")


if __name__ == "__main__":
    main()
