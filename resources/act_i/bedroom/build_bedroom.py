"""Build editable Act I bedroom assets and their Godot GLBs.

Run Blender --background --factory-startup --python build_bedroom.py --
    /absolute/path/to/strawberry-hollow/features/houses/family_house/bedroom
The .blend masters are saved beside this script. Blender X is east, Z is up.
"""
import bpy
import math
import os
import sys
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = sys.argv[sys.argv.index("--") + 1]
os.makedirs(OUT, exist_ok=True)

def reset():
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)
    for mat in list(bpy.data.materials):
        bpy.data.materials.remove(mat)

def mat(name, rgb, rough=.72):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*rgb, 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*rgb, 1)
    p.inputs["Roughness"].default_value = rough
    return m

def assign(o, m):
    o.data.materials.clear()
    o.data.materials.append(m)
    return o

def smooth(o):
    if o.type == "MESH":
        for p in o.data.polygons:
            p.use_smooth = True
    return o

def cube(name, loc, dims, m, bevel=.02):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc)
    o = bpy.context.object
    o.name = name
    o.dimensions = dims
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    assign(o, m)
    b = o.modifiers.new("Soft worked edges", "BEVEL")
    b.width = bevel
    b.segments = 3
    o.modifiers.new("Corner normals", "WEIGHTED_NORMAL")
    return o

def ball(name, loc, scale, m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20, ring_count=12, location=loc)
    o = bpy.context.object
    o.name = name
    o.scale = scale
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    return smooth(assign(o, m))

def line(name, pts, radius, m):
    c = bpy.data.curves.new(name, "CURVE")
    c.dimensions = "3D"
    c.resolution_u = 2
    c.bevel_depth = radius
    c.bevel_resolution = 1
    s = c.splines.new("POLY")
    s.points.add(len(pts)-1)
    for p, co in zip(s.points, pts):
        p.co = (*co, 1)
    o = bpy.data.objects.new(name, c)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(m)
    return o

def export(name):
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(HERE, name + ".blend"))
    # Export evaluated mesh geometry, including curves, grouped by material.
    deps = bpy.context.evaluated_depsgraph_get()
    objs = [o for o in bpy.context.scene.objects if o.type in {"MESH", "CURVE"}]
    groups = {}
    for o in objs:
        ev = o.evaluated_get(deps)
        mesh = bpy.data.meshes.new_from_object(ev, depsgraph=deps)
        if not mesh.vertices:
            bpy.data.meshes.remove(mesh)
            continue
        n = bpy.data.objects.new(o.name + " export", mesh)
        bpy.context.collection.objects.link(n)
        n.matrix_world = o.matrix_world.copy()
        key = mesh.materials[0].name if mesh.materials else "Default"
        groups.setdefault(key, []).append(n)
    bpy.ops.object.select_all(action="DESELECT")
    for members in groups.values():
        for o in members:
            o.select_set(True)
        bpy.context.view_layer.objects.active = members[0]
        bpy.ops.object.join()
        members[0].name = name + " | " + members[0].data.materials[0].name
        for o in bpy.context.selected_objects:
            o.select_set(False)
    for members in groups.values():
        members[0].select_set(True)
    bpy.ops.export_scene.gltf(filepath=os.path.join(OUT, name+".glb"),
                              export_format="GLB", use_selection=True,
                              export_yup=True, export_apply=True)

def signpow(x, e):
    return math.copysign(abs(x)**e, x)

def pillow(name, loc, dims, m, piping):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=40, ring_count=20, location=loc)
    o = bpy.context.object
    o.name = name
    for v in o.data.vertices:
        x,y,z = v.co
        v.co = (signpow(x,.48)*dims[0]/2, signpow(y,.48)*dims[1]/2,
                signpow(z,.85)*dims[2]/2)
    smooth(assign(o,m))
    pts = []
    for i in range(101):
        a = math.tau*i/100
        pts.append((loc[0]+signpow(math.cos(a),.48)*dims[0]/2,
                    loc[1]+signpow(math.sin(a),.48)*dims[1]/2, loc[2]))
    line("Pillow sewn edge",pts,.004,piping)

def ease(a,b,t):
    t=max(0,min(1,(t-a)/(b-a)))
    return t*t*(3-2*t)

def bed():
    reset()
    oak=mat("Honey oak",(.47,.205,.062),.43)
    grain=mat("Oak grain",(.36,.135,.035),.5)
    linen=mat("Warm ivory linen",(.89,.82,.69))
    seam=mat("Linen piping",(.73,.65,.51))
    quilt=mat("Butter yellow quilt",(.95,.62,.035))
    bind=mat("Quilt binding",(.79,.40,.052))
    for x, height, r in [(-.97,1.06,.075),(.97,.68,.053)]:
        for y in [-.48,.48]:
            cube("Rounded oak post",(x,y,height/2),(.105,.105,height),oak,.027)
            ball("Turned finial",(x,y,height+r*.60),(r,r,r),oak)
            cube("Post collar",(x,y,height-.025),(.12,.12,.045),oak,.018)
    for y in [-.47,.47]:
        cube("Side rail",(0,y,.265),(1.94,.085,.19),oak,.022)
    for x in [-.97,.97]:
        cube("End rail",(x,0,.30),(.085,.92,.16),oak,.02)
    for y in [-.32,-.16,0,.16,.32]:
        h=.52+.075*math.cos(y/.48*math.pi/2)
        cube("Headboard spindle",(-.97,y,.49+h/2),(.053,.058,h),oak,.014)
    # An arched crown, built as a continuous solid strip.
    verts=[]; faces=[]
    for i in range(25):
        y=-.46+.92*i/24
        z=1.00+.10*math.cos(y/.46*math.pi/2)
        verts.extend([(-1.02,y,z-.09),(-.92,y,z-.09),
                      (-.92,y,z),(-1.02,y,z)])
    for i in range(24):
        for j in range(4):
            a=i*4+j; b=i*4+(j+1)%4
            faces.append((a,b,b+4,a+4))
    faces.extend([(3,2,1,0),(96,97,98,99)])
    mesh=bpy.data.meshes.new("Arched crown"); mesh.from_pydata(verts,[],faces); mesh.update()
    o=bpy.data.objects.new("Arched oak crown",mesh); bpy.context.collection.objects.link(o); assign(o,oak)
    b=o.modifiers.new("Round crown edges","BEVEL"); b.width=.018; b.segments=3
    o.modifiers.new("Crown normals","WEIGHTED_NORMAL")
    # Fine grain lines on the visible side rails.
    for y in [-.514,.514]:
        for k in range(3):
            pts=[(-.85+1.7*i/30,y,.205+k*.047+.004*math.sin(i*.42+k)) for i in range(31)]
            line("Oak grain",pts,.0014,grain)
    cube("Mattress",(0,0,.422),(1.86,.90,.23),linen,.095)
    pillow("Soft white pillow",(-.67,0,.635),(.48,.76,.23),linen,seam)
    # Continuous draped quilt. Smooth square lofts sink into stitched channels.
    nx,ny=96,80
    verts=[]; faces=[]
    def surface(x,y):
        side=ease(.38,.66,abs(y))
        foot=ease(.83,1.03,x)
        dx=abs(((x+.43+.265/2) % .265)-.265/2)
        dy=abs(((y+.47+.235/2) % .235)-.235/2)
        gx=math.exp(-(dx/.028)**2)
        gy=math.exp(-(dy/.028)**2)
        puff=(1-gx)*(1-gy)
        return .57 + .024*puff - .24*side - .15*foot + .003*math.sin(x*9+y*4)
    def drape(x,y):
        z=surface(x,y)
        ay=abs(y)
        if ay>.38:
            t=min(1,(ay-.38)/.28)
            y=math.copysign(.38+.145*math.sin(t*math.pi/2),y)
        if x>.83:
            x=.83+.20*math.sin(min(1,(x-.83)/.20)*math.pi/2)
        return (x,y,z)
    for i in range(nx+1):
        x=-.43+1.46*i/nx
        for j in range(ny+1):
            y=-.66+1.32*j/ny
            verts.append(drape(x,y))
    for i in range(nx):
        for j in range(ny):
            a=i*(ny+1)+j
            faces.append((a,a+ny+1,a+ny+2,a+1))
    mesh=bpy.data.meshes.new("Lofted patchwork surface"); mesh.from_pydata(verts,[],faces); mesh.update()
    o=bpy.data.objects.new("Puffed yellow quilt",mesh); bpy.context.collection.objects.link(o)
    smooth(assign(o,quilt))
    for y in [-.66,.66]:
        line("Bound quilt hem",[drape(x,y) for x in [-.43+1.46*i/80 for i in range(81)]],.009,bind)
    for x in [-.43,1.03]:
        line("Bound quilt end",[drape(x,y) for y in [-.66+1.32*i/68 for i in range(69)]],.009,bind)
    # Folded-over edge at the head of the quilt.
    line("Turned quilt edge",[(drape(-.405,y)[0],drape(-.405,y)[1],surface(-.405,y)+.008) for y in [-.64+1.28*i/60 for i in range(61)]],.019,quilt)
    export("bed")

def carton(name, dims):
    reset()
    w,d,h=dims
    kraft=mat("Kraft cardboard",(.49,.255,.105))
    edge=mat("Folded cardboard",(.37,.17,.055))
    tape=mat("Paper packing tape",(.66,.395,.17),.53)
    cube("Carton",(0,0,h/2),(w,d,h),kraft,.016)
    # Top seam, continuous tape running down the two ends.
    cube("Top seam",(0,0,h+.001),(w-.018,.003,.003),edge,.001)
    cube("Top tape",(0,0,h+.004),(w+.002,d*.19,.007),tape,.003)
    for x in [-w/2,w/2]:
        cube("Tape end",(x,0,h-.06),(.007,d*.19,.12),tape,.003)
    export(name)

bed()
carton("carton_large",(.60,.42,.40))
carton("carton_small",(.40,.32,.29))
