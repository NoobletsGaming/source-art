"""Build the original family house exterior in survey (east, north, up) metres.

Run with Blender 5.2: blender -b -P build_exterior.py -- <game exterior.glb>
The resulting scene is batched by material. All geometry is authored here.
"""
import bpy
import bmesh
import math
import random
import sys
from pathlib import Path
from mathutils import Euler, Vector

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
rng = random.Random(350)
palette = {
    "Butter": "e9b965", "ButterLight": "f1c77b", "Ivory": "f5e1b9",
    "IvoryShade": "d6ba8d", "Sage": "85864c", "SageShade": "626539",
    "Shingle": "424b61", "Shingle2": "495367", "Shingle3": "50586a",
    "RoofBase": "303849", "Metal": "697282", "MetalEdge": "515b69",
    "Brick": "a3482e", "Brick2": "b35736", "Brick3": "923e2a",
    "Mortar": "bb8d65", "Timber": "a96730", "TimberLight": "c28642",
    "TimberDark": "88502b", "Brass": "c39743", "Glass": "82958b",
    "Dark": "43413a", "Plaster": "e5c99a", "Cloth": "f0dbaa"
}
def linear(c):
    c = c / 255
    return c / 12.92 if c <= .04045 else ((c+.055)/1.055)**2.4
def material(name, hx):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*[linear(int(hx[i:i+2],16)) for i in (0,2,4)], 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = m.diffuse_color
    p.inputs["Roughness"].default_value = .36 if name in ("Metal","MetalEdge","Brass","Glass") else .8
    p.inputs["Metallic"].default_value = .55 if name in ("Metal","MetalEdge","Brass") else 0
    if name == "Glass":
        p.inputs["Alpha"].default_value = .20
        m.diffuse_color[3] = .20
        m.surface_render_method = "DITHERED"
    return m
mats = {k:material(k,v) for k,v in palette.items()}
batches = {k: [[],[]] for k in palette}
faces_box = [(0,3,2,1),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
def poly(mat, vertices, faces):
    vs, fs = batches[mat]
    offset = len(vs)
    vs.extend(tuple(v) for v in vertices)
    fs.extend(tuple(offset+i for i in f) for f in faces)
def box(mat, xyz, size, rot=(0,0,0)):
    x,y,z = [v/2 for v in size]
    pts = [(-x,-y,-z),(x,-y,-z),(x,y,-z),(-x,y,-z),
           (-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)]
    R = Euler(rot).to_matrix()
    C = Vector(xyz)
    poly(mat,[C+R@Vector(p) for p in pts],faces_box)
def rod(mat, a, b, radius, sides=10):
    a,b=Vector(a),Vector(b)
    q=(b-a).to_track_quat('Z','Y')
    points=[]
    for p in (a,b):
        for i in range(sides):
            t=math.tau*i/sides
            points.append(p+q@Vector((radius*math.cos(t),radius*math.sin(t),0)))
    faces=[tuple(reversed(range(sides))),tuple(range(sides,2*sides))]
    faces += [(i,(i+1)%sides,(i+1)%sides+sides,i+sides) for i in range(sides)]
    poly(mat,points,faces)

# Facade coordinates: u runs east on front/back, north on the end walls;
# d is the outward offset from the wall plane.
def pos(side,u,d,h):
    return {"S":(u,-d,h),"N":(u,8+d,h),"E":(5+d,u,h),"W":(-5-d,u,h)}[side]
def fb(side,mat,u,d,h,w,t,z):
    size=(w,t,z) if side in ("S","N") else (t,w,z)
    box(mat,pos(side,u,d,h),size)
openings={
    "S":[(-3.2,-1.4,1.1,2.35),(-3.2,-1.4,3.7,5.2),
         (2.4,3.6,0,2.2),(2.3,3.7,3.7,5.2)],
    "E":[(1.4,2.6,3.7,5.2),(5.9,6.9,1.1,2.25)],
    "N":[], "W":[]}
# Horizontal lap boards have a projecting lower lip and taper at the top.
for side in ("S","E","N","W"):
    lo,hi=(-5,5) if side in ("S","N") else (0,8)
    for row in range(25):
        bottom=row*6/25
        top=(row+1)*6/25
        cuts=sorted(set([bottom,top]+[h for a,b,c,d in openings[side] for h in (c,d) if bottom<h<top]))
        for z0,z1 in zip(cuts,cuts[1:]):
            spans=[(lo,hi)]
            for a,b,c,d in openings[side]:
                if c < (z0+z1)/2 < d:
                    spans=[(l,r) for x,y in spans for l,r in ((x,min(y,a)),(max(x,b),y)) if r-l>.001]
            for a,b in spans:
                fb(side,"Plaster",(a+b)/2,-.115,(z0+z1)/2,b-a,.045,z1-z0)
                # Closed tapered plank, with a shadow line at each course.
                z0a=z0
                d0=.033-.024*(z0-bottom)/(top-bottom)
                d1=.033-.024*(z1-bottom)/(top-bottom)
                pts=[pos(side,u,d,z) for u,d,z in
                     [(a,0,z0a),(b,0,z0a),(b,d0,z0a),(a,d0,z0a),
                      (a,0,z1),(b,0,z1),(b,d1,z1),(a,d1,z1)]]
                poly("ButterLight" if row%7==2 else "Butter",pts,faces_box)
# Corner boards and sill plates.
for side,ends in (("S",(-4.96,4.96)),("N",(-4.96,4.96)),("E",(.04,7.96)),("W",(.04,7.96))):
    for u in ends:
        fb(side,"Ivory",u,.047,3,.14,.10,6)
    fb(side,"IvoryShade",0 if side in ("S","N") else 4,.05,.055,
       10 if side in ("S","N") else 8,.10,.11)

# Solid triangular end gables with horizontal siding trimmed to the slope.
for side in ("E","W"):
    pts=[pos(side,u,d,h) for d in (0,.035) for u,h in [(0,6),(8,6),(4,7.5)]]
    poly("Butter",pts,[(0,2,1),(3,4,5),(0,1,4,3),(1,2,5,4),(2,0,3,5)])
    for i in range(7):
        h0=6+i*1.5/7
        h1=min(7.5,h0+1.5/7-.008)
        span0=4*(1-(h0-6)/1.5)
        span1=4*(1-(h1-6)/1.5)
        pts=[pos(side,u,d,h) for d in (.035,.06) for u,h in
             [(4-span0,h0),(4+span0,h0),(4+span1,h1),(4-span1,h1)]]
        poly("ButterLight" if i%3==1 else "Butter",pts,faces_box)
    # triangular vent with louver slats
    pts=[pos(side,u,d,h) for d in (.065,.085) for u,h in [(3.65,6.32),(4.35,6.32),(4,7.07)]]
    poly("SageShade",pts,[(0,2,1),(3,4,5),(0,1,4,3),(1,2,5,4),(2,0,3,5)])
    for i in range(5):
        h=6.39+i*.115
        w=.70*(1-(h-6.32)/.75)
        fb(side,"Ivory",4,.098,h,w,.045,.035)
    for u in (0,8):
        rod("Ivory",pos(side,u,.12,6.03),pos(side,4,.12,7.55),.07,8)

# Asphalt roof slopes and staggered shingle courses.
pitch=math.atan2(1.5,4)
for sign in (-1,1):
    # sign -1 front, +1 rear; local +Y follows north.
    angle=-sign*pitch
    center=Vector((0,4+sign*2.15,7.5-2.15*math.tan(pitch)))
    box("RoofBase",center,(10.7,4.3/math.cos(pitch),.14),(angle,0,0))
    rows=21
    for row in range(rows):
        n=4+sign*((row+.5)*4.3/rows)
        h=7.5-abs(n-4)*math.tan(pitch)+.085
        width=.36
        left=-5.35
        start=left-(row%2)*width/2
        while start<5.35:
            a=max(left,start); b=min(5.35,start+width)
            if b-a>.02:
                box(rng.choice(["Shingle","Shingle","Shingle2","Shingle3"]),
                    ((a+b)/2,n,h),(b-a-.007,4.3/rows/math.cos(pitch)+.018,.025),
                    (-sign*(pitch-.04),0,0))
            start+=width
    n=4+sign*4.3
    h=7.5-4.3*math.tan(pitch)
    box("Ivory",(0,n,h-.08),(10.8,.16,.22))
    rod("MetalEdge",(-5.39,n+sign*.08,h-.02),(5.39,n+sign*.08,h-.02),.076,12)
for x in (-5.35,5.35):
    for n in (-.3,8.3):
        rod("Ivory",(x,n,5.94),(x,4,7.46),.085,8)
for i in range(30):
    x=-5.35+(i+.5)*10.7/30
    box("Shingle2",(x,4,7.59),(10.7/30-.004,.27,.065))
# Downspouts stand clear of the casement.
for x in (-4.88,4.88):
    rod("Ivory",(x,-.38,5.94),(x,-.17,5.70),.055)
    rod("Ivory",(x,-.17,5.70),(x,-.17,3.10),.055)
    for h in (3.4,4.7,5.5):
        fb("S","IvoryShade",x,.18,h,.16,.07,.055)

# Masonry chimney and brick foundation. Mortar core under individually laid brick.
def brick_wall(side,lo,hi,z0,z1,depth):
    fb(side,"Mortar",(lo+hi)/2,depth-.035,(z0+z1)/2,hi-lo,.07,z1-z0)
    rows=max(1,round((z1-z0)/.115))
    for j in range(rows):
        z=z0+(j+.5)*(z1-z0)/rows
        start=lo-(j%2)*.13
        while start<hi:
            a=max(lo,start); b=min(hi,start+.26)
            if b-a>.015:
                fb(side,rng.choice(["Brick","Brick","Brick2","Brick3"]),(a+b)/2,depth+.008,z,
                   b-a-.009,.032,(z1-z0)/rows-.011)
            start+=.26
for side in ("S","N","E","W"):
    a,b=(-5,5) if side in ("S","N") else (0,8)
    brick_wall(side,a,b,-.45,0,.01)
# Chimney brick courses around a solid core.
box("Mortar",(-3.1,4.2,7.95),(.65,.68,2.2))
for j in range(19):
    h=6.85+(j+.5)*2.2/19
    for s in (-1,1):
        for k in range(3):
            u=-.325+(k+.5)*.65/3
            box(rng.choice(["Brick","Brick2","Brick3"]),(-3.1+u,4.2+s*.344,h),
                (.65/3-.009,.034,2.2/19-.011))
            u=-.34+(k+.5)*.68/3
            box(rng.choice(["Brick","Brick2","Brick3"]),(-3.1+s*.329,4.2+u,h),
                (.034,.68/3-.009,2.2/19-.011))
box("IvoryShade",(-3.1,4.2,9.08),(.84,.86,.14))
box("Brick3",(-3.1,4.2,9.20),(.40,.42,.14))
box("Dark",(-3.1,4.2,9.28),(.44,.46,.04))
# Slender rooftop aerial and braces.
rod("Dark",(3.3,4.7,7.35),(3.3,4.7,9.5),.022)
for x in (3.03,3.57):
    rod("MetalEdge",(x,4.7,7.4),(3.3,4.7,7.92),.012)
rod("Dark",(3.3,4.18,9.28),(3.3,5.22,9.28),.017)
for i in range(6):
    n=4.2+i*.20
    half=.37-i*.035
    rod("MetalEdge",(3.3-half,n,9.28),(3.3+half,n,9.28),.012)

# Porch: brick piers and skirt, timber deck, open steps.
box("Mortar",(0,-1,-.30),(10,2,.30))
for j in range(3):
    for i in range(40):
        a=-5+i*.25
        box(rng.choice(["Brick","Brick2","Brick3"]),(a+.125,-2.012,-.45+(j+.5)*.10),
            (.24,.045,.09))
for x in (-4.75,-1.6,1.6,4.75):
    box("Mortar",(x,-1.88,-.23),(.39,.39,.44))
    for j in range(4):
        for s in (-1,1):
            box(rng.choice(["Brick","Brick2"]), (x,-1.88+s*.195,-.45+(j+.5)*.11),(.38,.035,.10))
            box(rng.choice(["Brick","Brick3"]), (x+s*.195,-1.88,-.45+(j+.5)*.11),(.035,.38,.10))
box("TimberDark",(0,-1,-.135),(10.15,2.05,.22))
for i in range(44):
    x=-5.075+(i+.5)*10.15/44
    box(rng.choice(["Timber","TimberLight","TimberLight"]),(x,-1,-.027),
        (10.15/44-.006,2.06,.054))
for n,h in ((-2.15,-.15),(-2.45,-.30)):
    box("TimberDark",(3,n,h-.08),(1.8,.30,.15))
    box("TimberLight",(3,n-.015,h-.025),(1.84,.32,.05))
# Standing seam shed roof; roof's high edge meets the facade.
angle=math.atan2(.24,2.3)
box("Metal",(0,-1.02,2.85),(10.65,2.3,.12),(angle,0,0))
for i in range(27):
    x=-5.28+i*10.56/26
    box("MetalEdge",(x,-1.02,2.923),(.025,2.30,.045),(angle,0,0))
box("Ivory",(0,-2.16,2.70),(10.72,.18,.20))
rod("MetalEdge",(-5.39,-2.24,2.76),(5.39,-2.24,2.76),.065,12)
for x in (-4.75,-1.6,1.6,4.75):
    box("Ivory",(x,-1.88,1.34),(.17,.17,2.68))
    box("Ivory",(x,-1.88,.15),(.26,.26,.30))
    box("IvoryShade",(x,-1.88,.32),(.23,.23,.07))
    box("Ivory",(x,-1.88,2.58),(.27,.27,.16))
    box("Ivory",(x,-1.88,2.47),(.22,.22,.06))
# Gap behind swing and clear entry route.
for a,b in ((-4.75,-3.48),(-1.48,1.6),(4,4.75)):
    for h in (.18,.91):
        box("Ivory",((a+b)/2,-1.88,h),(b-a,.10,.09))
    count=math.ceil((b-a)/.25)
    for j in range(1,count):
        x=a+(b-a)*j/count
        box("Ivory",(x,-1.88,.53),(.047,.047,.70))
for x in (-4.75,4.75):
    for h in (.18,.91):
        box("Ivory",(x,-.94,h),(.10,1.88,.09))
    for i in range(1,8):
        box("Ivory",(x,-1.88+i*1.88/8,.53),(.047,.047,.70))

# Window casings and shutters. Opening leaves and curtains are separate scene nodes.
def window(side,u,z,w,h,closed=False):
    for v in (u-w/2,u+w/2):
        fb(side,"Ivory",v,.105,z,.10,.18,h+.13)
    for v in (z-h/2,z+h/2):
        fb(side,"Ivory",u,.105,v,w+.15,.18,.10)
    fb(side,"Ivory",u,.17,z-h/2-.04,w+.26,.30,.10)
    fb(side,"Ivory",u,.115,z+h/2+.065,w+.25,.19,.11)
    for s in (-1,1):
        v=u+s*(w/2+.32)
        fb(side,"SageShade",v,.085,z,.51,.085,h)
        for a in (-.235,.235):
            fb(side,"Sage",v+a,.14,z,.055,.07,h)
        for h0 in (z-h/2+.045,z,z+h/2-.045):
            fb(side,"Sage",v,.15,h0,.48,.08,.075)
        for j in range(12):
            h0=z-h/2+.12+j*(h-.24)/11
            fb(side,"Sage",v,.146,h0,.40,.07,.060)
    if closed:
        fb(side,"Glass",u,.075,z,w-.09,.016,h-.09)
        fb(side,"Ivory",u,.145,z,.066,.10,h)
        fb(side,"Ivory",u,.145,z,w,.10,.065)
        for v in (u-w/4,u+w/4):
            fb(side,"Ivory",v,.145,z+h/4,.035,.075,h/2)
window("S",-2.3,1.725,1.8,1.25,True)
window("S",-2.3,4.45,1.8,1.5,True)
window("S",3,4.45,1.4,1.5)
window("E",2,4.45,1.2,1.5)
window("E",6.4,1.675,1,1.15,True)
# Open south casement leaves, two glazed framed panels swung outside.
for hinge,sgn in ((2.3,1),(3.7,-1)):
    a=(hinge,-.12,4.45)
    end=(hinge+sgn*.70*math.cos(math.radians(72)),-.12-.70*math.sin(math.radians(72)),4.45)
    dx,dy=end[0]-a[0],end[1]-a[1]
    yaw=math.atan2(dy,dx)
    cx,cy=(a[0]+end[0])/2,(a[1]+end[1])/2
    for x,y in ((a[0],a[1]),(end[0],end[1])):
        box("Ivory",(x,y,4.45),(.065,.075,1.45))
    for h in (3.73,4.45,5.17):
        box("Ivory",(cx,cy,h),(.70,.065,.065),(0,0,yaw))
    box("Ivory",(cx,cy,4.45),(.035,.065,1.40),(0,0,yaw))
    box("Glass",(cx,cy,4.45),(.63,.012,1.36),(0,0,yaw))
# Fixed arched door surround, with matching spandrels above the spring line.
for x in (2.335,3.665):
    fb("S","Ivory",x,.105,.80,.13,.19,1.60)
for i in range(24):
    a=math.pi*i/24; b=math.pi*(i+1)/24
    pts=[pos("S",3+r*math.cos(t),d,1.6+r*math.sin(t))
         for d in (.025,.20) for r,t in ((.60,a),(.73,a),(.73,b),(.60,b))]
    poly("Ivory",pts,faces_box)
# Fill the rectangular opening outside the arched casing.
for i in range(24):
    a=math.pi*i/24; b=math.pi*(i+1)/24
    x1=3+.60*math.cos(a); x2=3+.60*math.cos(b)
    h1=1.6+.60*math.sin(a); h2=1.6+.60*math.sin(b)
    pts=[pos("S",x,d,h) for d in (0,.028) for x,h in
         [(x1,h1),(x2,h2),(x2,2.2),(x1,2.2)]]
    poly("Butter",pts,faces_box)
# Exterior stop covers the clearance around the closed leaf. Its face is
# forward of the leaf, leaving the inward opening sweep unobstructed.
for x in (2.425,3.575):
    fb("S","Ivory",x,.052, .81,.075,.045,1.62)
for i in range(24):
    a=math.pi*i/24; b=math.pi*(i+1)/24
    pts=[pos("S",3+r*math.cos(t),d,1.62+r*math.sin(t))
         for d in (.045,.080) for r,t in ((.535,a),(.615,a),(.615,b),(.535,b))]
    poly("Ivory",pts,faces_box)
fb("S","TimberLight",3,.10,.022,1.20,.25,.045)

# Batch by material. Tiny bevels catch light along the edges without costly nodes.
for name,(verts,faces) in batches.items():
    if not verts:
        continue
    mesh=bpy.data.meshes.new(name)
    mesh.from_pydata(verts,[],faces)
    bm=bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
    bm.to_mesh(mesh)
    bm.free()
    mesh.update()
    obj=bpy.data.objects.new(name,mesh)
    bpy.context.collection.objects.link(obj)
    obj.data.materials.append(mats[name])
    if name in ("Ivory","IvoryShade","Sage","SageShade","Timber","TimberLight","Metal","MetalEdge","Brass","Dark"):
        bevel=obj.modifiers.new("Soft painted edges","BEVEL")
        bevel.width=.006
        bevel.segments=1
        bevel.affect="EDGES"
        bevel.limit_method="ANGLE"
        normal=obj.modifiers.new("Weighted corner normals","WEIGHTED_NORMAL")
        normal.keep_sharp=True
bpy.ops.object.select_all(action="SELECT")
bpy.context.view_layer.objects.active=next(iter(bpy.context.selected_objects))
out=Path(sys.argv[sys.argv.index("--")+1]).resolve()
out.parent.mkdir(parents=True,exist_ok=True)
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(Path(__file__).with_name("family_house.blend")))
bpy.ops.export_scene.gltf(filepath=str(out),export_format="GLB",export_apply=True)
# The front curtain is separate so the game can move it around its rail.
verts=[]
faces=[]
cols,rows=32,40
for j in range(rows+1):
    t=j/rows
    for i in range(cols+1):
        u=i/cols
        x=3.12 + .44*u - .035*t*t + .025*math.sin(t*math.pi)
        n=.075 - .41*t*t + .032*math.cos(u*math.tau*4)*(0.7+.3*t)
        h=5.19-1.40*t + .022*t*t*math.cos(u*math.tau*2)
        verts.append((x,n,h))
for j in range(rows):
    for i in range(cols):
        a=j*(cols+1)+i
        faces.append((a,a+1,a+cols+2,a+cols+1))
mesh=bpy.data.meshes.new("Folded linen")
mesh.from_pydata(verts,[],faces)
mesh.update()
obj=bpy.data.objects.new("South curtain",mesh)
bpy.context.collection.objects.link(obj)
obj.data.materials.append(mats["Cloth"])
for face in mesh.polygons:
    face.use_smooth=True
solid=obj.modifiers.new("Linen edge","SOLIDIFY")
solid.thickness=.006
bpy.ops.object.select_all(action="DESELECT")
obj.select_set(True)
bpy.context.view_layer.objects.active=obj
bpy.ops.export_scene.gltf(filepath=str(out.with_name("south_curtain.glb")),
    export_format="GLB",export_apply=True,use_selection=True)
bpy.ops.wm.save_as_mainfile(filepath=str(Path(__file__).with_name("family_house.blend")))
