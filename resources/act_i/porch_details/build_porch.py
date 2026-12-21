"""Build the Act I porch props with Blender 5.2 in background.

Run: Blender -b -P resources/act_i/porch_details/build_porch.py
Set PORCH_GAME_DIR to override the sibling game's porch_details output folder.
The editable scene is saved next to this script; GLBs are the runtime copies.

Blender coordinates: east X, north Y, up Z. Every GLB is exported at its
own origin; the saved source scene lays the pieces out side by side.
"""
import bpy
import math
import random
import numpy as np
from mathutils import Vector
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = HERE.parent.parent.parent.parent / "strawberry-hollow" / "features" / "act_opening" / "porch_details"
# The game and source repositories may be separate checkouts.
import os
OUT = Path(os.environ.get("PORCH_GAME_DIR", str(OUT)))
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)

def linear(v):
    return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4

def color(hexcode):
    return tuple(linear(int(hexcode[i:i+2], 16)/255) for i in (0,2,4)) + (1,)

def material(name, hexcode, rough=.65, metal=0, alpha=1, emission=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = color(hexcode)[:3] + (alpha,)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = m.diffuse_color
    p.inputs["Roughness"].default_value = rough
    p.inputs["Metallic"].default_value = metal
    p.inputs["Alpha"].default_value = alpha
    if emission:
        p.inputs["Emission Color"].default_value = color(hexcode)
        p.inputs["Emission Strength"].default_value = emission
    if alpha < 1:
        m.surface_render_method = "DITHERED"
    return m

olive = material("Olive enamel", "8a9054", .46)
edge = material("Olive moulding", "9a9e61", .44)
shadow = material("Recess shadow", "696b39", .68)
brass = material("Aged warm brass", "d49a39", .28, .72)
glass = material("Amber glazing", "e5af61", .21, .10, .60)
oak = material("Honey oak", "a96029", .57)
oaklight = material("Oak edge", "c17e3a", .52)
dark = material("Iron and chain", "574533", .4, .60)
cream = material("Gingham cream", "ead6a2", .92)
ging = material("Gingham ochre", "ae8548", .92)
gingdark = material("Gingham crossing", "806039", .92)
leaf = material("Fern green", "628031", .8)
leaf2 = material("Fern light", "92a842", .8)
leaf3 = material("Leaf shade", "405f2b", .8)
wicker = material("Woven basket", "906133", .85)
pot = material("Glazed stoneware", "d2a464", .32)
pottrim = material("Stoneware bands", "a56e38", .4)
blue = material("Hydrangea blue", "819dc2", .78)
bluelight = material("Hydrangea pale", "aab8d1", .78)
bluedark = material("Hydrangea dusk", "627fa8", .78)
lampglass = material("Lantern warm glass", "ffd184", .25, .05, .52)
bulb = material("Lantern bulb", "ffcb78", .35, 0, 1, 2.0)

# A packed, low contrast paint grain survives the glTF round trip.
def paint_grain(mat):
    size=256
    yy,xx=np.mgrid[0:size,0:size]/size
    grain=(.46*np.sin(math.tau*(yy*79+np.sin(xx*math.tau*2)*.7))
           +.28*np.sin(math.tau*(yy*121+np.sin(xx*math.tau*3)*.5))
           +.16*np.sin(math.tau*(yy*29+xx*2)))
    # Generated image pixels are encoded as sRGB when exported to glTF.
    # Convert the material's linear values once to keep the painted colour.
    base=np.array([12.92*c if c <= .0031308 else 1.055*c**(1/2.4)-.055
                   for c in mat.diffuse_color[:3]])
    pixels=np.ones((size,size,4),dtype=np.float32)
    pixels[:,:,:3]=np.clip(base[None,None,:]*(1+grain[:,:,None]*.075),0,1)
    image=bpy.data.images.new(mat.name+" grain",width=size,height=size,alpha=False)
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    tex=mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image=image
    mat.node_tree.links.new(tex.outputs["Color"],
                           mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"])
paint_grain(olive)
paint_grain(edge)

# The hall side is painted timber. Keep the porch finish unchanged and use
# faint, mostly straight brush variation on the sheltered interior face.
def interior_paint(name, hexcode, rough):
    mat=material(name,hexcode,rough)
    size=512
    yy,xx=np.mgrid[0:size,0:size]/size
    rng=np.random.default_rng(356)
    grain=np.zeros((size,size))
    for freq,weight in ((19,.34),(41,.28),(79,.20),(137,.12)):
        phase=rng.uniform(0,math.tau)
        grain += weight*np.sin(math.tau*freq*xx + phase
                               + .13*np.sin(math.tau*yy*2+phase))
    grain += .18*np.sin(math.tau*(xx*5+yy))
    base=np.array([12.92*c if c <= .0031308 else 1.055*c**(1/2.4)-.055
                   for c in mat.diffuse_color[:3]])
    pixels=np.ones((size,size,4),dtype=np.float32)
    pixels[:,:,:3]=np.clip(base[None,None,:]*(1+grain[:,:,None]*.012),0,1)
    image=bpy.data.images.new(name+" subtle brush finish",width=size,height=size,alpha=False)
    image.pixels.foreach_set(pixels.ravel())
    image.pack()
    tex=mat.node_tree.nodes.new("ShaderNodeTexImage")
    tex.image=image
    mat.node_tree.links.new(tex.outputs["Color"],
                           mat.node_tree.nodes.get("Principled BSDF").inputs["Base Color"])
    return mat

inside_olive=interior_paint("Hall olive paint","8a9054",.55)
inside_edge=interior_paint("Hall olive moulding","9a9e61",.53)

# A batch has one mesh per material, so small repeated details stay inexpensive.
class Batch:
    def __init__(self):
        self.parts = {}
    def add(self, mat, verts, faces, smooth=False):
        v, f, s = self.parts.setdefault(mat, ([], [], []))
        offset = len(v)
        v.extend(tuple(p) for p in verts)
        f.extend(tuple(offset+i for i in face) for face in faces)
        s.extend([smooth]*len(faces))
    def box(self, mat, center, size):
        x,y,z = center
        a,b,c = (n/2 for n in size)
        v=[(x+i*a,y+j*b,z+k*c) for i,j,k in
           [(-1,-1,-1),(1,-1,-1),(1,1,-1),(-1,1,-1),
            (-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)]]
        self.add(mat,v,[(3,2,1,0),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7),(4,5,6,7)])
    def tube(self, mat, a, b, radius, n=8, end=None):
        a,b = Vector(a),Vector(b)
        axis=(b-a).normalized()
        u=axis.cross(Vector((0,0,1)) if abs(axis.z)<.9 else Vector((0,1,0))).normalized()
        v=axis.cross(u)
        end=radius if end is None else end
        pts=[p + (u*math.cos(t*math.tau/n)+v*math.sin(t*math.tau/n))*r
             for p,r in ((a,radius),(b,end)) for t in range(n)]
        faces=[tuple(range(n-1,-1,-1)),tuple(range(n,2*n))]
        faces += [(i,(i+1)%n,(i+1)%n+n,i+n) for i in range(n)]
        self.add(mat,pts,faces,True)
    def sphere(self, mat, center, scale, n=10, rings=6):
        c=Vector(center)
        pts=[c+Vector((0,0,-scale[2]))]
        for j in range(1,rings):
            lat=-math.pi/2+math.pi*j/rings
            for i in range(n):
                t=math.tau*i/n
                pts.append(c+Vector((scale[0]*math.cos(lat)*math.cos(t),
                                     scale[1]*math.cos(lat)*math.sin(t),scale[2]*math.sin(lat))))
        pts.append(c+Vector((0,0,scale[2])))
        faces=[(0,1+(i+1)%n,1+i) for i in range(n)]
        for j in range(rings-2):
            a=1+j*n
            faces += [(a+i,a+(i+1)%n,a+(i+1)%n+n,a+i+n) for i in range(n)]
        a=1+(rings-2)*n
        faces += [(a+i,a+(i+1)%n,len(pts)-1) for i in range(n)]
        self.add(mat,pts,faces,True)
    def ring(self, mat, center, u, v, major, minor, count=16, sides=5, ratio=1):
        c,u,v=Vector(center),Vector(u).normalized(),Vector(v).normalized()
        normal=u.cross(v).normalized()
        pts=[]
        for i in range(count):
            t=math.tau*i/count
            radial=u*math.cos(t)+v*math.sin(t)
            mid=c+u*(major*math.cos(t))+v*(major*ratio*math.sin(t))
            for j in range(sides):
                q=math.tau*j/sides
                pts.append(mid+minor*(radial*math.cos(q)+normal*math.sin(q)))
        faces=[(i*sides+j,((i+1)%count)*sides+j,((i+1)%count)*sides+(j+1)%sides,
                i*sides+(j+1)%sides) for i in range(count) for j in range(sides)]
        self.add(mat,pts,faces,True)
    def objects(self, name, bevel=0):
        objs=[]
        for mat,(verts,faces,smooth) in self.parts.items():
            me=bpy.data.meshes.new(name+" "+mat.name)
            me.from_pydata(verts,[],faces)
            me.materials.append(mat)
            me.update()
            uv=me.uv_layers.new(name="Surface UV")
            for poly in me.polygons:
                axis=max(range(3),key=lambda i:abs(poly.normal[i]))
                for li in poly.loop_indices:
                    co=me.vertices[me.loops[li].vertex_index].co
                    if axis == 1:
                        uv.data[li].uv=(co.x/1.12,co.z/2.16)
                    elif axis == 0:
                        uv.data[li].uv=(co.y,co.z/2.16)
                    else:
                        uv.data[li].uv=(co.x/1.12,co.y)
            for poly,sm in zip(me.polygons,smooth):
                poly.use_smooth=sm
            ob=bpy.data.objects.new(name+" "+mat.name,me)
            bpy.context.collection.objects.link(ob)
            if bevel and not any(smooth):
                mod=ob.modifiers.new("Soft edge", "BEVEL")
                mod.width=bevel
                mod.segments=2
                mod=ob.modifiers.new("Face normals", "WEIGHTED_NORMAL")
            objs.append(ob)
        return objs

def arch(cx, half, bottom, spring, steps=24):
    return [(cx-half,bottom),(cx+half,bottom)] + [
        (cx+half*math.cos(math.pi*i/steps),spring+half*math.sin(math.pi*i/steps))
        for i in range(steps+1)]

def slab(batch, mat, outline, y0, y1):
    n=len(outline)
    vs=[(x,y,z) for y in (y0,y1) for x,z in outline]
    # X,Z counterclockwise faces south (-Y).
    fs=[tuple(range(n)),tuple(range(2*n-1,n-1,-1))]
    fs += [(i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n)]
    batch.add(mat,vs,fs)

def arch_ring(batch, mat, outer, inner, y0, y1):
    n=len(outer)
    vs=[(x,y,z) for y in (y0,y1) for path in (outer,inner) for x,z in path]
    fs=[]
    for i in range(n):
        j=(i+1)%n
        fs += [(i,j,n+j,n+i),(2*n+i,3*n+i,3*n+j,2*n+j),
               (i,2*n+i,2*n+j,j),(n+i,n+j,3*n+j,3*n+i)]
    batch.add(mat,vs,fs)

def export(name, batch, bevel=0, extra=()):
    import shutil
    import tempfile
    objs=batch.objects(name,bevel) + list(extra)
    bpy.ops.object.select_all(action="DESELECT")
    for ob in objs:
        ob.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]
    if os.environ.get("PORCH_ONLY") and name != os.environ["PORCH_ONLY"]:
        return objs
    # The exporter may emit intermediate PNGs for packed generated images.
    # Keep only the self-contained GLB in the runtime directory.
    with tempfile.TemporaryDirectory() as tmp:
        path=Path(tmp)/(name+".glb")
        bpy.ops.export_scene.gltf(filepath=str(path), export_format="GLB",
                                  use_selection=True, export_apply=True, export_animations=False)
        shutil.copyfile(path,OUT/path.name)
    return objs

door=Batch()
outer=arch(-.56,.56,0,1.60)
opening=arch(-.56,.375,1.22,1.60)
arch_ring(door,olive,outer,opening,-.0425,.0425)
# Thin raised glazing bead around the moving light.
for y in (-.046,.046):
    arch_ring(door,edge,arch(-.56,.393,1.202,1.60),opening,y-.007,y+.007)
    # Two fielded panels, with stepped rails on both faces.
    for x in (-.765,-.355):
        door.box(shadow,(x,y,.61),(.335,.012,.79))
        door.box(edge,(x,y*1.11,.61),(.307,.012,.756))
        door.box(olive,(x,y*1.23,.61),(.264,.014,.704))
    # Three columns, two rows, and a fan above.
    for x in (-.685,-.435):
        door.box(edge,(x,y,1.41),(.019,.022,.38))
    for z in (1.41,1.60):
        door.box(edge,(-.56,y,z),(.75,.022,.021))
    for angle in (math.pi/4,math.pi/2,3*math.pi/4):
        a=(-.56+.12*math.cos(angle),y,1.60+.12*math.sin(angle))
        b=(-.56+.37*math.cos(angle),y,1.60+.37*math.sin(angle))
        door.tube(edge,a,b,.009,6)
    for i in range(12):
        a=math.pi*i/12
        b=math.pi*(i+1)/12
        door.tube(edge,(-.56+.12*math.cos(a),y,1.60+.12*math.sin(a)),
                  (-.56+.12*math.cos(b),y,1.60+.12*math.sin(b)),.009,6)
slab(door,glass,opening,-.009,.009)
for z in (.30,.90,1.48):
    door.tube(brass,(0,0,z-.045),(0,0,z+.045),.018,10)
    for h in (-.03,0,.03):
        door.ring(dark,(0,0,z+h),(1,0,0),(0,1,0),.018,.002,10,4)
# Split the north-facing interior surfaces from the unchanged porch finish.
# The door is built in X/Z, with its hall side along positive Y.
for outside,inside in ((olive,inside_olive),(edge,inside_edge)):
    verts,faces,smooth=door.parts[outside]
    kept_faces=[]; kept_smooth=[]; inner_faces=[]; inner_smooth=[]
    for face,sm in zip(faces,smooth):
        if all(verts[i][1] > .02 for i in face):
            inner_faces.append(face); inner_smooth.append(sm)
        else:
            kept_faces.append(face); kept_smooth.append(sm)
    door.parts[outside]=(verts,kept_faces,kept_smooth)
    door.parts[inside]=(verts,inner_faces,inner_smooth)
assets=[export("front_door_leaf",door,.003)]

knob=Batch()
plates=Batch()
# Local origin is the spindle axis, in the leaf plane.
for side in (-1,1):
    plates.tube(brass,(0,side*.043,0),(0,side*.058,0),.052,16)
    plates.ring(brass,(0,side*.061,0),(1,0,0),(0,0,1),.043,.005)
    knob.tube(brass,(0,side*.06,0),(0,side*.115,0),.018,12)
    knob.sphere(brass,(0,side*.129,0),(.045,.038,.045),16,8)
    # Key escutcheon is part of this assembly.
    plates.sphere(brass,(0,side*.052,-.115),(.032,.011,.055),12,8)
    plates.sphere(dark,(0,side*.063,-.106),(.009,.003,.012),8,5)
    plates.box(dark,(0,side*.064,-.12),(.009,.004,.02))
assets.append(export("front_door_spindle",knob))
assets.append(export("front_door_plates",plates))

swing=Batch()
# Seat faces south. Slats, rolled arms and paired suspension chains.
for i in range(5):
    swing.box(oaklight,(0,-.24+i*.12,.55),(1.82,.10,.055))
for z in (.72,.88,1.04,1.20):
    swing.box(oak,(0,.27+(z-.72)*.13,z),(1.82,.052,.112))
for x in (-.85,.85):
    swing.box(oak,(x,0,.50),(.09,.66,.09))
    swing.tube(oak,(x,.25,.49),(x,.34,1.28),.038,8)
    swing.tube(oak,(x,-.24,.56),(x,-.24,.84),.03,8)
    swing.box(oaklight,(x,0,.86),(.095,.65,.055))
    for y in (-.22,.24):
        # Alternating link planes keep the chain readable at close range.
        for i in range(25):
            z=.59+i*.084
            u=(1,0,0) if i%2 else (0,1,0)
            swing.ring(dark,(x,y,z),u,(0,0,1),.027,.005,8,4,1.75)
def cushions(batch):
    """Two sewn pillows with continuous normals and checks across the padding."""
    verts, faces, colors = [], [], []
    n=36  # Six subdivisions per gingham square.
    seat=.581  # The cord radius brings the bottom to the seat at .5775.
    for cx,cy,width,height,lean,roll,yaw in (
        (-.55,.1145,.40,.41,.095,-.055,.035),
        ( .55,.1111,.39,.40,.100, .065,-.035),
    ):
        points=[]
        local_faces=[]
        local_colors=[]
        def point(u,v,side):
            # A rounded square outline and a full, gently crowned centre.
            r=max(abs(u),abs(v))
            k=(abs(u/r)**10+abs(v/r)**10)**(-.1) if r else 1
            x=width*.5*u*k
            z=height*.5*v*k
            depth=.018+.095*max(0,1-u*u)**.55*max(0,1-v*v)**.55
            y=lean*v+side*depth
            xr=x*math.cos(roll)+z*math.sin(roll)
            zr=-x*math.sin(roll)+z*math.cos(roll)
            return (cx+xr*math.cos(yaw)-y*math.sin(yaw),
                    cy+xr*math.sin(yaw)+y*math.cos(yaw),.785+zr)
        for side in (-1,1):
            for j in range(n+1):
                for i in range(n+1):
                    points.append(point(2*i/n-1,2*j/n-1,side))
        layer=(n+1)**2
        def check(i,j):
            a,b=(i//6)%2,(j//6)%2
            return 2 if a and b else 1 if a or b else 0
        for side in (0,1):
            for j in range(n):
                for i in range(n):
                    a=side*layer+j*(n+1)+i
                    q=(a,a+1,a+n+2,a+n+1)
                    local_faces.append(q if side==0 else tuple(reversed(q)))
                    local_colors.append(check(i,j))
        # The side band joins both padded faces around a narrow seam.
        boundary=([i for i in range(n)] +
                  [j*(n+1)+n for j in range(n)] +
                  [n*(n+1)+i for i in range(n,0,-1)] +
                  [j*(n+1) for j in range(n,0,-1)])
        mid=[]
        for a in boundary:
            front=Vector(points[a])
            back=Vector(points[a+layer])
            p=(front+back)*.5
            p.x=cx+(p.x-cx)*1.008
            p.z=.785+(p.z-.785)*1.008
            mid.append(len(points))
            points.append(tuple(p))
        for k,a in enumerate(boundary):
            t=(k+1)%len(boundary)
            b=boundary[t]
            local_faces.extend([(b,a,mid[k],mid[t]),
                                (mid[t],mid[k],a+layer,b+layer)])
            local_colors.extend([check((k% n) if k<n else n-1,
                                       0 if k<n else (k%n))]*2)
        # Flatten a small contact patch against the seat.
        dz=seat-min(p[2] for p in points)-.008
        points=[(x,y,max(seat,z+dz)) for x,y,z in points]
        # Sewn cord follows the same perimeter as the side band.
        seam=[Vector(points[i]) for i in mid]
        for k,a in enumerate(seam):
            b=seam[(k+1)%len(seam)]
            batch.tube(ging,a,b,.0035,5)
        offset=len(verts)
        verts.extend(points)
        faces.extend(tuple(offset+i for i in f) for f in local_faces)
        colors.extend(local_colors)
        print("Cushion contact:", min(p[2] for p in points),
              "rear extent:", round(max(p[1] for p in points),3),
              "vertices:", len(points), "faces:", len(local_faces))
    me=bpy.data.meshes.new("Padded gingham")
    me.from_pydata(verts,[],faces)
    for mat in (cream,ging,gingdark):
        me.materials.append(mat)
    for poly,idx in zip(me.polygons,colors):
        poly.material_index=idx
        poly.use_smooth=True
    me.update()
    ob=bpy.data.objects.new("Sewn gingham cushions",me)
    bpy.context.collection.objects.link(ob)
    return ob

padding=cushions(swing)
assets.append(export("porch_swing",swing,.006,(padding,)))

fern=Batch()
fern.tube(wicker,(0,0,-.17),(0,0,.06),.13,12,.21)
for z,r in ((-.15,.14),(-.09,.16),(-.03,.18),(.04,.21)):
    fern.ring(oaklight,(0,0,z),(1,0,0),(0,1,0),r,.012)
for a in (0,math.tau/3,2*math.tau/3):
    fern.tube(dark,(.18*math.cos(a),.18*math.sin(a),.04),(0,0,.48),.009,6)
rng=random.Random(350)
for i in range(22):
    a=i*2.39996
    u=Vector((math.cos(a),math.sin(a),0))
    v=Vector((-u.y,u.x,0))
    length=rng.uniform(.30,.51)
    rise=rng.uniform(.12,.28)
    def frond(t):
        return u*(length*t)+Vector((0,0,.05+rise*math.sin(math.pi*t)-.19*t*t))
    for j in range(5):
        fern.tube(leaf2,frond(j/5),frond((j+1)/5),.005,5,.003)
    for j in range(1,9):
        t=j/10
        p=frond(t)
        length2=.09*math.sin(math.pi*t)
        for side in (-1,1):
            tip=p+v*(side*length2)+u*(length2*.50)+Vector((0,0,-.018))
            mid=p.lerp(tip,.52)+Vector((0,0,.013))
            w=u*(length2*.24)
            fern.add((leaf,leaf2,leaf3)[(i+j)%3],[p,mid-w,tip,mid+w,mid],
                     [(0,1,4),(1,2,4),(2,3,4),(3,0,4)])
assets.append(export("hanging_fern",fern))

flowers=Batch()
flowers.tube(pot,(0,0,.03),(0,0,.34),.14,16,.21)
flowers.ring(pottrim,(0,0,.045),(1,0,0),(0,1,0),.14,.018)
flowers.ring(pot,(0,0,.32),(1,0,0),(0,1,0),.207,.028)
flowers.tube(wicker,(0,0,.33),(0,0,.34),.18,16)
for i in range(14):
    a=i*2.39996
    r=.20*math.sqrt((i+1)/14)
    c=Vector((r*math.cos(a),r*math.sin(a),.48+.17*(1-r/.24)))
    flowers.tube(leaf3,(0,0,.31),c,.009,6)
    flowers.sphere(leaf,(c.x*1.1,c.y*1.1,.43),(.09,.055,.035),8,4)
    for j in range(8):
        b=j*math.tau/8
        q=c+Vector((.065*math.cos(b),.065*math.sin(b),.028*math.sin(b*2)))
        flowers.sphere((blue,bluelight,bluedark)[(i+j)%3],q,(.042,.042,.038),8,4)
    flowers.sphere(bluelight,c,(.043,.043,.038),8,4)
assets.append(export("potted_hydrangea",flowers))

lantern=Batch()
# Wall is at local north +Y; the lantern projects toward the porch (-Y).
lantern.sphere(dark,(0,0,0),(.095,.028,.16),12,8)
lantern.tube(dark,(0,-.015,.07),(0,-.20,.14),.021,10)
lantern.tube(dark,(0,-.20,.14),(0,-.24,.07),.018,8)
lantern.tube(dark,(0,-.24,-.23),(0,-.24,-.19),.09,8,.12)
lantern.tube(brass,(0,-.24,-.19),(0,-.24,-.17),.12,8)
lantern.tube(lampglass,(0,-.24,-.17),(0,-.24,.04),.093,8,.12)
lantern.tube(dark,(0,-.24,.04),(0,-.24,.07),.14,8)
lantern.tube(dark,(0,-.24,.07),(0,-.24,.15),.14,8,.035)
lantern.sphere(bulb,(0,-.24,-.05),(.05,.05,.082))
for i in range(4):
    a=math.tau*i/4+math.pi/4
    lantern.tube(dark,(.093*math.cos(a),-.24+.093*math.sin(a),-.17),
                 (.12*math.cos(a),-.24+.12*math.sin(a),.04),.009,6)
assets.append(export("porch_lantern",lantern))

# Layout for inspection only; each GLB above retains its local origin.
for index, group in enumerate(assets):
    for obj in group:
        obj.location.x=index*3
bpy.ops.object.select_all(action="DESELECT")
bpy.context.preferences.filepaths.save_version=0
bpy.ops.wm.save_as_mainfile(filepath=str(HERE/"porch_details.blend"))
