"""Build the fixed, weathered cloth and two loose ends in Blender metres.

Coordinates are relative to the root's crossing origin. Tail UV.x runs from
zero at the attachment to one at the free edge. This includes the frayed ends.
The wrap and knot have independent meshes and should remain stationary.
"""
import bpy
import math
from mathutils import Vector
from mathutils.bvhtree import BVHTree

PI = math.pi
TAU = 2 * PI


def _material(name, rgb):
    # Color values below are scene-linear, chosen for soft spring light.
    mat = bpy.data.materials.new(name)
    mat.diffuse_color = (*rgb, 1)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = (*rgb, 1)
    bsdf.inputs["Roughness"].default_value = 0.91
    bsdf.inputs["Sheen Weight"].default_value = 0.18
    mat.use_backface_culling = False
    return mat


class Cloth:
    """One indexed mesh, including the fine threads in its UV space."""
    def __init__(self):
        self.vertices = []
        self.faces = []
        self.uv = []
        self.slots = []

    def vert(self, p, u, v):
        self.vertices.append(tuple(p))
        self.uv.append((u, v))
        return len(self.vertices) - 1

    def face(self, a, b, c, d, slot):
        self.faces.append((a, b, c, d))
        self.slots.append(slot)

    def finish(self, name, mats):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.update()
        for mat in mats:
            mesh.materials.append(mat)
        uv = mesh.uv_layers.new(name="UVMap")
        for loop in mesh.loops:
            uv.data[loop.index].uv = self.uv[loop.vertex_index]
        for poly, slot in zip(mesh.polygons, self.slots):
            poly.material_index = slot
            poly.use_smooth = True
        obj = bpy.data.objects.new(name, mesh)
        bpy.context.collection.objects.link(obj)
        return obj


def _surface(name, sample, mats, motion=False, count=72):
    cloth = Cloth()
    across = 6
    for i in range(count + 1):
        t = i / count
        for j in range(across + 1):
            v = j / across
            cloth.vert(sample(t, v), t, v)
    for i in range(count):
        for j in range(across):
            a = i * (across + 1) + j
            cloth.face(a, a + 1, a + across + 2, a + across + 1, 0)

    # Small woven warp threads run along the length, subtly catching light.
    # Offset strips to either side so both sides remain legible close up.
    for side in (-1, 1):
        for j in range(1, 4):
            v = j / 4
            first = None
            for i in range(count + 1):
                t = i / count
                tangent = sample(min(1, t + .001), v) - sample(max(0, t - .001), v)
                cross = sample(t, min(1, v + .001)) - sample(t, max(0, v - .001))
                normal = tangent.cross(cross).normalized()
                lift = normal * (.00010 * side)
                # Alternate very slightly to suggest woven crossings.
                lift *= 1 + .20 * math.cos(i * PI)
                a = cloth.vert(sample(t, v - .007) + lift, t, v - .007)
                b = cloth.vert(sample(t, v + .007) + lift, t, v + .007)
                if first is not None:
                    cloth.face(first, first + 1, b, a, 1 if j % 3 else 2)
                first = a
        # The two woven selvedges.
        for v in (.018, .982):
            first = None
            for i in range(count + 1):
                t = i / count
                tangent = sample(min(1, t + .001), v) - sample(max(0, t - .001), v)
                cross = sample(t, min(1, v + .001)) - sample(t, max(0, v - .001))
                lift = tangent.cross(cross).normalized() * (.00014 * side)
                a = cloth.vert(sample(t, max(0, v - .009)) + lift, t, v - .009)
                b = cloth.vert(sample(t, min(1, v + .009)) + lift, t, v + .009)
                if first is not None:
                    cloth.face(first, first + 1, b, a, 2)
                first = a
    if motion:
        # Fine transverse threads make the weave visible in the low reverse.
        for k in range(1, 32):
            t = k / 32
            tangent = sample(min(1, t + .001), .5) - sample(max(0, t - .001), .5)
            cross = sample(t, .501) - sample(t, .499)
            lift = tangent.cross(cross).normalized() * .00015
            prev = None
            for j in range(7):
                v = j / 6
                a = cloth.vert(sample(t - .0018, v) + lift, t - .0018, v)
                b = cloth.vert(sample(t + .0018, v) + lift, t + .0018, v)
                if prev is not None:
                    cloth.face(prev, prev + 1, b, a, 1 if k % 3 else 2)
                prev = a
        # Ragged edge threads, all with UV.x=1 at the free edge.
        for j in range(17):
            v = (j + .5) / 17
            end = sample(1, v)
            tangent = (end - sample(.98, v)).normalized()
            width = (sample(1, min(1, v + .01)) - sample(1, max(0, v - .01))).normalized()
            length = .003 + .005 * (0.5 + 0.5 * math.sin(j * 4.71))
            start = cloth.vert(end - width * .00012, 1, v)
            cloth.vert(end + width * .00012, 1, v)
            cloth.vert(end + tangent * length + width * .00008, 1, v)
            cloth.vert(end + tangent * length - width * .00008, 1, v)
            cloth.face(start, start + 1, start + 2, start + 3, 2)
    return cloth.finish(name, mats)


def _spline(points, t):
    n = len(points) - 1
    u = max(0., min(1., t)) * n
    i = min(int(u), n - 1)
    f = u - i
    a = points[max(0, i - 1)]
    b = points[i]
    c = points[i + 1]
    d = points[min(n, i + 2)]
    return .5 * ((2*b) + (-a+c)*f + (2*a-5*b+4*c-d)*f*f + (-a+3*b-3*c+d)*f*f*f)


def _tail(points, width, drape=False):
    points = [Vector(p) for p in points]
    def sample(t, v):
        p = _spline(points, t)
        d = (_spline(points, min(1, t + .001)) - _spline(points, max(0, t - .001))).normalized()
        # Across the fabric, roughly along the bark. Twist gently at the tip.
        ref = Vector((0, 1, 0))
        if drape:
            # Keep the cloth width in the plane seen from the catch camera.
            side = Vector((0, -d.z, d.y)).normalized()
        else:
            side = (ref - d * d.dot(ref)).normalized()
        normal = d.cross(side).normalized()
        twist = .28 * math.sin(t * PI * 1.4)
        side = side * math.cos(twist) + normal * math.sin(twist)
        normal = d.cross(side).normalized()
        taper = 1.0 - .56 * t**5 if drape else 1.0
        w = width * (0.76 + .24 * math.sin(PI * t)) * taper
        # Small uneven cuts at the loose edge.
        p -= d * (t**18) * (.0012 + .0012 * math.sin(v * 31.0))
        return p + side * ((v-.5) * w) + normal * (
            .00075 * math.sin(v * TAU + t * 4) * math.sin(PI * v)
            + .0007 * math.sin(v * PI))
    return sample


def _bark_clearance():
    """Project cloth onto the actual crossing surface in its local space."""
    bark = bpy.data.objects.get("Root | crossing bark")
    if bark is None:
        raise RuntimeError("Build the crossing bark before the ribbon")
    mesh = bark.data
    tree = BVHTree.FromPolygons([v.co.copy() for v in mesh.vertices],
                               [tuple(p.vertices) for p in mesh.polygons])

    def fit(point, margin):
        p = Vector(point)
        hit, normal, _, distance = tree.find_nearest(p)
        if hit is None:
            return p
        signed = (p - hit).dot(normal)
        if signed < margin:
            return hit + normal * margin
        return p
    def radial(point, margin, clamp=False):
        # Cast along a continuous radial field in each transverse section.
        # Free cloth stays where authored unless it would enter the bark.
        p = Vector(point)
        centre = Vector((-.086, p.y, .119))
        delta = p - centre
        direction = delta.normalized()
        hit, normal, _, _ = tree.ray_cast(centre + direction * .4, -direction, .5)
        if hit is None:
            return p
        limit = (hit - centre).dot(direction) + margin
        radius = delta.length
        if not clamp:
            return centre + direction * limit
        # Smooth maximum avoids a hard crease where the cloth leaves the bark.
        k = .001
        radius = max(radius, limit) + max(k - abs(radius-limit), 0)**2 / (4*k)
        return centre + direction * radius
    return radial


def build_ribbon():
    radial = _bark_clearance()
    def fitted(sample, margin):
        return lambda t, v: radial(sample(t, v), margin, clamp=True)
    mats = [
        _material("Ribbon • faded rose linen", (.48, .115, .16)),
        _material("Ribbon • rose warp", (.54, .155, .20)),
        _material("Ribbon • worn selvedge", (.62, .21, .25)),
    ]
    # Two overlapping turns hug the circular crossing. The end lies at the knot.
    def wrap(t, v):
        angle = .77 + TAU * (2*t - 2)
        y = .029 - .058*t + (v-.5)*.029
        r = .083 + .00065 * math.sin(v*PI*6 + t*12) + .0015*math.sin(v*PI)
        return Vector((-.086 + r*math.cos(angle) + .04*math.sin(angle), y, .119 + r*math.sin(angle)))
    _surface("Ribbon_Wrap", lambda t, v: radial(wrap(t, v), .0045), mats, count=192)

    # A small flattened crossing, tucked under itself, without bow loops.
    knot_points = [(.003, -.028, .170), (.010, -.012, .182),
                   (-.001, .004, .191), (.007, .018, .179),
                   (.003, .025, .167)]
    _surface("Ribbon_Knot", fitted(_tail(knot_points, .025), .005), mats, count=40)
    _surface("Ribbon_LongTail", fitted(_tail([
        (.009, -.012, .181), (.053, -.048, .182),
        (.105, -.082, .164), (.113, -.087, .139),
        (.079, -.059, .111), (.036, -.024, .108), (0, 0, .120)
    ], .020, drape=True), .010), mats, motion=True, count=72)
    _surface("Ribbon_ShortTail", fitted(_tail([
        (.006, .010, .181), (.027, .028, .174),
        (.038, .041, .162), (.035, .049, .149)
    ], .016, drape=True), .010), mats, motion=True, count=40)
