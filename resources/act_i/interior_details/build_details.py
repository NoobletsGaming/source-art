"""Build the small, reusable Act I interior props. Coordinates use Godot's Y-up frame."""
import bpy, math, os, random
from mathutils import Vector
from pathlib import Path

HERE = Path(__file__).resolve().parent
OUT = Path(os.environ.get("ACT_I_DETAILS_OUT", HERE.parents[3] / "strawberry-hollow/features/houses/family_house/details"))
OUT.mkdir(parents=True, exist_ok=True)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
M = {}
def mat(name, hex, rough=.65, metal=0):
    rgb = [int(hex[i:i+2],16)/255 for i in (0,2,4)]
    # Blender stores linear values.
    rgb = [c/12.92 if c < .04045 else ((c+.055)/1.055)**2.4 for c in rgb]
    m=bpy.data.materials.new(name); m.diffuse_color=(*rgb,1); m.use_nodes=True
    p=m.node_tree.nodes.get("Principled BSDF"); p.inputs["Base Color"].default_value=(*rgb,1)
    p.inputs["Roughness"].default_value=rough; p.inputs["Metallic"].default_value=metal
    M[name]=m
for args in [
    ("Walnut","92512c"),("Grain","a76637"),("GrainDark","764123"),
    ("Charcoal","33332c"),("Bezel","70533a"),("Glass","343e39",.21,.12),
    ("Grille","51473a"),("Brass","ba914e",.32,.65),("Silver","b6b8a8",.27,.7),
    ("Ivory","f0dfb7"),("Red","bb625d"),("Kraft","c28b52"),("Fold","a66f3c"),
    ("Paper","dfb376"),("Cream","f4e3bc"),("Bread","bc813f"),("Crumb","efd39a"),
    ("Lettuce","70944b"),("Tomato","c46042"),("Berry","c74940",.42),
    ("Leaf","557b45"),("Pink","e49b9c"),("PinkDark","bc6c76"),
    ("Sleeve","af7744"),("Leather","995b33"),("Stitch","d19a5d"),
    ("Ink","315c58"),("MapPaper","eadbb3"),("Cheese","efc45f"),
    ("Ham","d88b80"),("Crust","b47637"),("Seed","ebc381")]:
    mat(*args)
def cv(p): return Vector((p[0],-p[2],p[1]))
def dims(d): return (d[0],d[2],d[1])
def finish(o,name,m):
    o.name=name; o.data.materials.clear(); o.data.materials.append(M[m]); return o
def box(name,p,d,m,r=0):
    bpy.ops.mesh.primitive_cube_add(size=1,location=cv(p)); o=bpy.context.object
    o.scale=dims(d); bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    finish(o,name,m)
    if r:
        mod=o.modifiers.new("Soft edges","BEVEL"); mod.width=r; mod.segments=3
        bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier=mod.name)
        mod=o.modifiers.new("Corner normals","WEIGHTED_NORMAL")
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return o
def oval(name,p,d,m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=20,ring_count=10,location=cv(p)); o=bpy.context.object
    o.scale=tuple(a/2 for a in dims(d)); bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    finish(o,name,m)
    for f in o.data.polygons: f.use_smooth=True
    return o
def rod(name,a,b,r,m,r2=None):
    a,b=cv(a),cv(b); v=b-a
    bpy.ops.mesh.primitive_cone_add(vertices=16,radius1=r,radius2=r if r2 is None else r2,depth=v.length,location=(a+b)/2)
    o=bpy.context.object; o.rotation_euler=v.to_track_quat("Z","Y").to_euler(); finish(o,name,m)
    for f in o.data.polygons: f.use_smooth=True
    return o
def ring(name,p,major,minor,m,axis=(0,1,0)):
    bpy.ops.mesh.primitive_torus_add(major_segments=32,minor_segments=8,major_radius=major,minor_radius=minor,location=cv(p))
    o=bpy.context.object; o.rotation_euler=cv(axis).to_track_quat("Z","Y").to_euler(); finish(o,name,m)
    for f in o.data.polygons: f.use_smooth=True
    return o
def export(name):
    objs=list(bpy.context.scene.objects)
    only=os.environ.get("ACT_I_DETAILS_ONLY")
    if only and name not in only.split(","):
        for o in objs: bpy.data.objects.remove(o,do_unlink=True)
        return
    # Merge each material into one draw surface for inexpensive runtime instances.
    groups={}
    for o in objs: groups.setdefault(o.data.materials[0].name,[]).append(o)
    merged=[]
    for label,parts in groups.items():
        bpy.ops.object.select_all(action="DESELECT")
        for o in parts: o.select_set(True)
        bpy.context.view_layer.objects.active=parts[0]
        if len(parts)>1: bpy.ops.object.join()
        parts[0].name=label
        merged.append(parts[0])
    objs=merged
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs: o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+".glb")),export_format="GLB",use_selection=True,export_apply=True)
    for o in objs: bpy.data.objects.remove(o,do_unlink=True)
def woodgrain():
    # Inlaid veneer grain follows the cabinet along its depth.
    rng=random.Random(356)
    for i in range(23):
        z=-.405+i*.036
        x=rng.uniform(-.17,-.10); end=rng.uniform(.09,.17)
        box("Veneer top grain",((x+end)/2,.6505,z),(end-x,.0007,rng.uniform(.001,.003)),["Grain","GrainDark"][i%4==0])
    for side in [-1,1]:
        for i in range(16):
            y=.045+i*.036
            box("Veneer side grain",(0,y,side*.4405),(.32,.0018,.0008),["Grain","GrainDark"][i%4==0])
# Walnut tabletop television, facing +X.
box("Walnut cabinet",(0,.337,0),(.43,.626,.88),"Walnut",.045)
for x in [-.14,.14]:
    for z in [-.31,.31]: box("Rubber foot",(x,.018,z),(.065,.036,.075),"Charcoal",.009)
woodgrain()
box("Front bezel",(.214,.34,-.01),(.032,.555,.825),"Bezel",.025)
box("Screen gasket",(.235,.35,-.115),(.025,.477,.58),"Charcoal",.025)
box("Convex smoked glass",(.251,.35,-.115),(.042,.443,.544),"Glass",.034)
box("Control panel",(.237,.34,.315),(.022,.53,.18),"Charcoal",.009)
for y,r in [(.49,.047),(.365,.034)]:
    rod("Dial surround",(.243,y,.312),(.257,y,.312),r*1.15,"Brass")
    rod("Knurled dial",(.258,y,.312),(.28,y,.312),r,"Bezel")
    box("Dial indicator",(.282,y+.013,.312),(.004,.026,.006),"Ivory",.001)
for i in range(8):
    box("Speaker louvre",(.253,.105+i*.021,.315),(.012,.008,.133),"Grille",.002)
export("television")
# Loose power lead runs over the console and terminates in a visible plug.
pts=[(-.206,.19,.18),(-.22,.06,.30),(-.15,.025,.45),(.025,.024,.50),(.09,.024,.59),(.02,.024,.64)]
for a,b in zip(pts,pts[1:]): rod("Rubber cable",a,b,.009,"Charcoal")
for p in pts[1:-1]: oval("Cable bend",p,(.018,.018,.018),"Charcoal")
box("Plug moulding",(.02,.035,.65),(.075,.055,.078),"Charcoal",.012)
for x in [.0,.04]: box("Exposed prong",(x,.035,.704),(.012,.024,.045),"Brass",.002)
export("plug")
box("Remote shell",(0,.0115,0),(.048,.023,.145),"Charcoal",.009)
box("Remote seam",(0,.009,0),(.0485,.002,.144),"Grille",.006)
oval("Power key",(0,.024,-.048),(.017,.008,.017),"Red")
for z in [-.018,.004,.026,.048]:
    for x in [-.012,.012]: box("Raised key",(x,.024,z),(.015,.006,.012),"Ivory",.003)
export("remote")
# A shallow open folded kraft tray with four berries.
box("Tray base",(0,.005,0),(.145,.01,.12),"Kraft",.006)
for x in [-.068,.068]:
    o=box("Folded side",(x,.027,0),(.008,.05,.12),"Paper",.002); o.rotation_euler.y=0
for z in [-.056,.056]: box("Folded end",(0,.027,z),(.133,.05,.008),"Paper",.002)
for x,z in [(-.034,-.025),(.031,-.025),(-.032,.026),(.032,.026)]:
    oval("Strawberry",(x,.042,z),(.049,.047,.046),"Berry")
    for j in range(4):
        a=j*math.pi/2
        oval("Calyx",(x+math.cos(a)*.009,.063,z+math.sin(a)*.009),(.020,.004,.009),"Leaf")
    for j in range(5):
        a=j*1.2566
        oval("Seed",(x+math.cos(a)*.020,.042,z+math.sin(a)*.020),(.003,.005,.003),"Ivory")
export("berry_tray")
# Two hand-cut deli triangles on wax paper.
box("Wax paper",(0,.0015,0),(.18,.003,.15),"Paper",.001)
def surface(name,points,faces,material,smooth=False):
    me=bpy.data.meshes.new(name); me.from_pydata([cv(p) for p in points],[],faces); me.update()
    o=bpy.data.objects.new(name,me); bpy.context.collection.objects.link(o); me.materials.append(M[material])
    if smooth:
        for f in me.polygons: f.use_smooth=True
    return o
def rounded_triangle(tri, radius):
    # Round each corner with a short quadratic arc.
    pts=[]
    for i,p in enumerate(tri):
        a=Vector(tri[(i-1)%3]); b=Vector(p); c=Vector(tri[(i+1)%3])
        start=b+(a-b).normalized()*radius; end=b+(c-b).normalized()*radius
        for j in range(4):
            t=j/3; q=(1-t)**2*start+2*(1-t)*t*b+t*t*end; pts.append(tuple(q))
    return pts
def slice_prism(name,tri,y0,y1,material,radius=.004,crusted=False):
    edge=rounded_triangle(tri,radius); n=len(edge)
    pts=[(x,y,z) for y in (y0,y1) for x,z in edge]
    faces=[tuple(range(n)),tuple(reversed(range(n,2*n)))]
    faces.extend((i,i+n,(i+1)%n+n,(i+1)%n) for i in range(n))
    o=surface(name,pts,faces,material)
    if crusted:
        # Assign crust directly to the bread sides, keeping it continuous
        # around the rounded outside and leaving the diagonal cut pale.
        o.data.materials.append(M["Crust"])
        def distance(p,a,b):
            p=Vector(p); a=Vector(a); b=Vector(b); d=b-a
            return (p-a.lerp(b,max(0,min(1,(p-a).dot(d)/d.length_squared)))).length
        for i in range(n):
            mid=(Vector(edge[i])+Vector(edge[(i+1)%n]))/2
            outside=min(distance(mid,tri[0],tri[1]),distance(mid,tri[0],tri[2]))
            cut=distance(mid,tri[1],tri[2])
            if outside<cut: o.data.polygons[i+2].material_index=1
    bpy.context.view_layer.objects.active=o; o.select_set(True)
    mod=o.modifiers.new("Tender edge","BEVEL"); mod.width=min(.002,(y1-y0)*.24); mod.segments=2
    bpy.ops.object.modifier_apply(modifier=mod.name)
    mod=o.modifiers.new("Soft normals","WEIGHTED_NORMAL"); bpy.ops.object.modifier_apply(modifier=mod.name)
def moved(tri,dx,dz,scale=1):
    cx=sum(p[0] for p in tri)/3; cz=sum(p[1] for p in tri)/3
    return [(cx+(x-cx)*scale+dx,cz+(z-cz)*scale+dz) for x,z in tri]
def ripple(name,tri,height,material,amount,phase):
    # Barycentric sheet follows the triangular cut and curls at the edges.
    N=8; pts=[]; ids={}
    for i in range(N+1):
        for j in range(N+1-i):
            u=i/N; v=j/N; w=1-u-v
            x=w*tri[0][0]+u*tri[1][0]+v*tri[2][0]
            z=w*tri[0][1]+u*tri[1][1]+v*tri[2][1]
            y=height+amount*(math.sin(u*15+v*6+phase)*.65+math.sin(v*19-u*4)*.35)
            ids[i,j]=len(pts); pts.append((x,y,z))
    faces=[]
    for i in range(N):
        for j in range(N-i):
            faces.append((ids[i,j],ids[i,j+1],ids[i+1,j]))
            if j<N-i-1: faces.append((ids[i+1,j],ids[i,j+1],ids[i+1,j+1]))
    o=surface(name,pts,faces,material,True)
    mod=o.modifiers.new("Thin folded slice","SOLIDIFY"); mod.thickness=.0012
    bpy.context.view_layer.objects.active=o; bpy.ops.object.modifier_apply(modifier=mod.name)
def fleck(name,x,y,z,rx,rz,material):
    # Tiny printed details need only a flat six-sided surface.
    pts=[(x+rx*math.cos(j*math.tau/6),y,z+rz*math.sin(j*math.tau/6)) for j in range(6)]
    surface(name,pts,[tuple(reversed(range(6)))],material)
def bread_cap(tri):
    edge=rounded_triangle(tri,.006); n=len(edge)
    centre=sum((Vector(p) for p in tri),Vector((0,0)))/3
    pts=[]
    for r in (1,.78,.50,.22):
        for p in edge:
            q=centre.lerp(Vector(p),r)
            y=.0579+.0036*(1-r*r)+.00025*math.sin(q.x*250+q.y*130)*(1-r)
            pts.append((q.x,y,q.y))
    pts.append((centre.x,.0615,centre.y))
    faces=[]
    for k in range(3):
        for i in range(n):
            j=(i+1)%n
            faces.append((k*n+j,k*n+i,(k+1)*n+i,(k+1)*n+j))
    for i in range(n): faces.append((3*n+(i+1)%n,3*n+i,4*n))
    surface("Soft uneven bread crown",pts,faces,"Crumb",True)
rng=random.Random(35621)
halves=[
    [(-.054,-.047),(.050,-.047),(-.054,.045)],
    [( .054, .047),(-.050, .047),( .054,-.045)],
]
for h,tri in enumerate(halves):
    # Separate the cut faces slightly so both triangles remain readable.
    tri=moved(tri,(-.002 if h==0 else .002),(-.002 if h==0 else .002))
    cx=sum(x for x,z in tri)/3; cz=sum(z for x,z in tri)/3
    a=-.035 if h==0 else .055
    tri=[(cx+(x-cx)*math.cos(a)-(z-cz)*math.sin(a),
          cz+(x-cx)*math.sin(a)+(z-cz)*math.cos(a)) for x,z in tri]
    slice_prism("Bottom bread crumb",tri,.0035,.017,"Crumb",.005,True)
    ripple("Ruffled lettuce",moved(tri,0,0,1.08),.020,"Lettuce",.003,h)
    ripple("Folded deli ham",moved(tri,.001,-.001,1.01),.027,"Ham",.0045,h+1)
    slice_prism("Cheese slice",moved(tri,.002,.001,1.04),.032,.0345,"Cheese",.001)
    # Tomato discs sit on the cheese with their pale seeds visible at the cut.
    for u,v in [(.23,.28),(.55,.20)]:
        w=1-u-v
        x=w*tri[0][0]+u*tri[1][0]+v*tri[2][0]
        z=w*tri[0][1]+u*tri[1][1]+v*tri[2][1]
        rod("Tomato skin",(x,.035,z),(x,.041,z),.014,"Berry")
        rod("Tomato flesh",(x,.041,z),(x,.042,z),.0125,"Tomato")
        for j in range(5):
            a=j*math.tau/5
            fleck("Tomato seed",x+.007*math.cos(a),.0423,z+.007*math.sin(a),.001,.00175,"Seed")
    top=moved(tri,.001,-.001,.96)
    slice_prism("Top bread crumb",top,.044,.058,"Crumb",.006,True)
    bread_cap(top)
    # A few shallow warm flecks give the soft top a baked surface.
    for j in range(20):
        u=rng.random(); v=rng.random()
        if u+v>.88: u=.88-u; v=.88-v
        if u<.09 or v<.09 or u+v>.84: continue
        w=1-u-v; x=w*top[0][0]+u*top[1][0]+v*top[2][0]
        z=w*top[0][1]+u*top[1][1]+v*top[2][1]
        r=max(0,1-3*min(u,v,w))
        y=.0579+.0036*(1-r*r)+.00025*math.sin(x*250+z*130)*(1-r)
        fleck("Bread crumb fleck",x,y+.0002,z,.0009,.00125,"Paper")
export("sandwich")
# Separate wrapper can turn about its paper crease.
box("Wax fold",(0,.001,0),(.07,.002,.065),"Paper",.001)
export("wrapper")
box("Napkin",(0,.003,0),(.10,.006,.15),"Cream",.003)
for x in [-.041,.041]: box("Embossed edge",(x,.0061,0),(.001,.0005,.13),"MapPaper",.0002)
export("napkin")
# Gable carton with a bent straw and printed fruit.
box("Milk carton",(0,.043,0),(.055,.086,.055),"Pink",.003)
box("Carton seam",(0,.090,0),(.055,.012,.055),"Pink",.002)
for z in [-.014,.014]:
    o=box("Gable fold",(0,.100,z),(.054,.006,.034),"Pink",.001)
    o.rotation_euler.x=math.copysign(.55,z)
box("Crimp",(0,.112,0),(.055,.009,.004),"PinkDark",.001)
oval("Printed berry",(0,.050,.0278),(.026,.034,.0015),"Berry")
for x in [-.007,0,.007]: oval("Printed leaf",(x,.066,.0284),(.011,.008,.001),"Leaf")
rod("Straw",( .014,.106,.008),(.014,.158,.008),.0025,"PinkDark")
rod("Bent straw",(.014,.158,.008),(-.012,.166,.008),.0025,"PinkDark")
export("milk")
box("Coffee body base",(0,.005,0),(.045,.01,.045),"Ivory",.006)
rod("Paper cup",(0,.005,0),(0,.102,0),.029,"Ivory",.041)
rod("Cardboard sleeve",(0,.028,0),(0,.075,0),.0335,"Sleeve",.0395)
for y in [.032,.039,.046,.053,.060,.067,.074]:
    ring("Sleeve rib",(0,y,0),.0335+(y-.028)/.047*.006,.0008,"Kraft")
rod("Lid rim",(0,.102,0),(0,.108,0),.046,"Cream")
rod("Lid crown",(0,.108,0),(0,.115,0),.042,"Ivory",.038)
box("Sip opening",(0,.1155,.026),(.013,.001,.005),"Bezel",.001)
export("coffee")
box("Pen barrel",(0,.007,0),(.011,.011,.105),"Charcoal",.005)
rod("Pen tip",(0,.007,.052),(0,.007,.072),.005,"Silver",.001)
rod("Click cap",(0,.007,-.062),(0,.007,-.052),.004,"Silver")
box("Pocket clip",(.005,.012,-.035),(.003,.003,.040),"Silver",.001)
export("pen")
box("Leather folio",(0,.008,0),(.16,.016,.23),"Leather",.006)
box("Page block",(.001,.008,0),(.148,.009,.215),"Cream",.003)
box("Folio cover",(0,.015,0),(.16,.004,.23),"Leather",.002)
for z in [-.108,.108]:
    for i in range(17): box("Saddle stitch",(-.071+i*.0088,.0174,z),(.004,.0008,.001),"Stitch")
for x in [-.074,.074]:
    for i in range(24): box("Saddle stitch",(x,.0174,-.102+i*.0088),(.001,.0008,.004),"Stitch")
export("binder")
box("Keypad phone",(0,.011,0),(.047,.022,.11),"Charcoal",.008)
box("Dark display",(0,.023,-.027),(.034,.002,.028),"Glass",.003)
for z in [.0,.014,.028,.042]:
    for x in [-.014,0,.014]: box("Keypad",(x,.023,z),(.009,.003,.008),"Grille",.002)
export("phone")
ring("Split ring",(0,.004,0),.015,.0016,"Silver")
for x,z,m in [(-.012,.019,"Brass"),(.008,.020,"Silver"),(.023,.009,"Charcoal")]:
    ring("Key eye",(x,.004,z),.006,.0015,m)
    box("Key shaft",(x,.004,z+.017),(.006,.003,.027),m,.001)
    box("Key tooth",(x+.003,.004,z+.026),(.008,.003,.008),m,.001)
export("keys")
# Each fold is an independent panel with front and reverse printed surfaces.
for side,file in [("Front","brochure_front.png"),("Back","brochure_back.png")]:
    image=bpy.data.images.load(str(HERE/file),check_existing=True)
    m=bpy.data.materials.new("Brochure"+side); m.use_nodes=True
    nt=m.node_tree; p=nt.nodes.get("Principled BSDF"); p.inputs["Roughness"].default_value=.85
    tex=nt.nodes.new("ShaderNodeTexImage"); tex.image=image
    nt.links.new(tex.outputs["Color"],p.inputs["Base Color"]); M["Brochure"+side]=m
for panel in range(3):
    box("Paper core",(.0495,0,0),(.099,.001,.210),"MapPaper")
    for side,y in [("Front",.0006),("Back",-.0006)]:
        coords=[(0,y,-.105),(.099,y,-.105),(.099,y,.105),(0,y,.105)]
        mesh=bpy.data.meshes.new("Print"); mesh.from_pydata([cv(c) for c in coords],[],[(3,2,1,0) if side=="Front" else (0,1,2,3)])
        mesh.update(); o=bpy.data.objects.new("Print "+side,mesh); bpy.context.collection.objects.link(o)
        o.data.materials.append(M["Brochure"+side]); uv=mesh.uv_layers.new(name="Print UV")
        for poly in mesh.polygons:
            for li in poly.loop_indices:
                vi=mesh.loops[li].vertex_index; x,_,z=coords[vi]
                uv.data[li].uv=((panel+x/.099)/3,1-(z+.105)/.210)
    export("brochure_"+str(panel))
