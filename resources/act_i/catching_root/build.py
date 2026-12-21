"""Build the shared Act I root. Blender metres, X east, Y north, Z up."""
import bpy
import math
import random
import runpy
import argparse
import sys
from pathlib import Path
from mathutils import Vector, Quaternion, noise

HERE = Path(__file__).resolve().parent
parser = argparse.ArgumentParser()
parser.add_argument("--output", type=Path, default=HERE.parents[3] / "strawberry-hollow/assets/environment/act_i/catching_root.glb")
parser.add_argument("--blend", type=Path, default=HERE / "catching_root.blend")
args = parser.parse_args(sys.argv[sys.argv.index("--")+1:] if "--" in sys.argv else [])
OUT = args.output.resolve()
R = random.Random(344)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
for collection in list(bpy.data.collections):
    if collection.name != "Collection" and collection.users == 0:
        bpy.data.collections.remove(collection)
scene = bpy.context.scene
scene.unit_settings.system = "METRIC"

def linear(c):
    return c / 12.92 if c < .04045 else ((c + .055) / 1.055) ** 2.4
def color(hexcode):
    s = hexcode.lstrip("#")
    return tuple(linear(int(s[i:i+2],16)/255) for i in (0,2,4))
def mix(a,b,t):
    t = max(0,min(1,t))
    return tuple(x*(1-t)+y*t for x,y in zip(a,b))
DARK, MID, LIGHT = map(color, ("5e402a","98663c","c4945d"))
MOSS0, MOSS1, MOSS2 = map(color, ("475329","829544","bec465"))

def material(name, rough):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (1,1,1,1)
    m.use_nodes = True
    n = m.node_tree.nodes
    bs = n.get("Principled BSDF")
    bs.inputs["Roughness"].default_value = rough
    vc = n.new("ShaderNodeVertexColor")
    vc.layer_name = "SurfaceColor"
    m.node_tree.links.new(vc.outputs["Color"],bs.inputs["Base Color"])
    return m
bark = material("Root · weathered oak bark", .91)
moss = material("Moss · sunlit cushions", .96)
leaf = material("Bank plants · leaf and petals", .83)

class Surface:
    def __init__(self):
        self.v=[]; self.f=[]; self.c=[]
    def vert(self,p,c):
        self.v.append(tuple(p)); self.c.append((*c,1.0))
        return len(self.v)-1
    def face(self,*indices):
        self.f.append(indices)
    def finish(self,name,mat,smooth=True):
        mesh=bpy.data.meshes.new(name)
        mesh.from_pydata(self.v,[],self.f)
        mesh.update()
        attr=mesh.color_attributes.new(name="SurfaceColor",type="FLOAT_COLOR",domain="POINT")
        attr.data.foreach_set("color",[v for c in self.c for v in c])
        mesh.color_attributes.active_color = attr
        ob=bpy.data.objects.new(name,mesh)
        bpy.context.collection.objects.link(ob)
        ob.data.materials.append(mat)
        if smooth:
            for f in mesh.polygons: f.use_smooth=True
        return ob

def catmull(a,b,c,d,t):
    return .5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t)

def sample(points,t):
    n=len(points)-1
    t=max(0,min(n-1e-8,t*n))
    i=int(t); f=t-i
    return catmull(Vector(points[max(0,i-1)]),Vector(points[i]),
                   Vector(points[min(n,i+1)]),Vector(points[min(n,i+2)]),f)

def frame(points,t):
    p=sample(points,t)
    tangent=(sample(points,min(1,t+.0008)).to_3d()-sample(points,max(0,t-.0008)).to_3d()).normalized()
    ex=(Vector((1,0,0))-tangent*tangent.x).normalized()
    ez=ex.cross(tangent).normalized()
    return p.to_3d(),max(.0005,p[3]),tangent,ex,ez

def ease(x):
    x=max(0,min(1,x)); return x*x*(3-2*x)

def bark_surface(points,t,a,central=False):
    p,r,tan,ex,ez=frame(points,t)
    # Keep the grip and the cloth contact surface at their measured radius.
    protect=1.0
    if central:
        protect=ease((abs(p.y)-.07)/.105)
    wave=math.sin(11*a + 1.25*math.sin(11*t+3*a))
    wave2=math.sin(23*a + 1.9*math.sin(16*t+5*a))
    grain=noise.noise(Vector((math.cos(a)*4,math.sin(a)*4,t*30)))
    groove=(.5+.5*wave)**7
    rad=r*(1+protect*(.074*wave+.038*wave2+.080*grain-.23*groove))
    n=(ex*math.cos(a)+ez*math.sin(a)).normalized()
    p=p+n*rad
    if central:
        shear=1-ease((abs(p.y)-.07)/.105)
        p.x += .04*math.sin(a)*shear
    high=(.55+.12*wave2+.16*grain-.58*groove+.11*wave)
    col=mix(DARK,MID, min(1,high*1.45))
    col=mix(col,LIGHT,max(0,high-.53)*1.2)
    return p,n,col,tan

def tube(points,steps,sides,central=False):
    s=Surface()
    for i in range(steps+1):
        t=i/steps
        for j in range(sides):
            a=math.tau*j/sides
            p,n,c,tan=bark_surface(points,t,a,central)
            s.vert(p,c)
    for i in range(steps):
        for j in range(sides):
            a=i*sides+j; b=i*sides+(j+1)%sides
            # outward normals with ex and ez frame
            s.face(a,a+sides,b+sides,b)
    s.face(*reversed(range(sides)))
    s.face(*range(steps*sides,(steps+1)*sides))
    return s

# x, y, z, radius in metres. The central bark grip has a circular 82 mm section.
main=[
 (-.01,-1.10,-.04,.025),(-.03,-.75,.17,.080),(.015,-.40,.13,.11),
 (-.02,-.18,.12,.108),(-.086,-.07,.119,.082),(-.086,0,.119,.082),
 (-.086,.07,.119,.082),(-.02,.18,.12,.115),(-.04,.34,.12,.11),
 (-.12,.72,.19,.08),(-.22,1.15,.03,.02)]
tube(main,180,56,True).finish("Root | crossing bark",bark)
branches=[
 [(-.03,-.72,.15,.063),(.12,-.83,.10,.055),(.26,-.96,.035,.025),(.35,-1.07,-.19,.004)],
 [(.0,-.43,.13,.072),(-.19,-.54,.11,.057),(-.33,-.68,.04,.028),(-.42,-.79,.065,.003)],
 [(-.025,-.20,.12,.068),(.075,-.29,.09,.051),(.15,-.42,.045,.026),(.21,-.51,-.14,.003)],
 [(-.025,.23,.12,.071),(.095,.33,.10,.060),(.20,.47,.05,.026),(.26,.60,-.16,.003)],
 [(-.06,.43,.15,.067),(-.23,.50,.11,.052),(-.36,.65,.055,.026),(-.45,.76,.09,.004)],
 [(-.12,.72,.18,.06),(.01,.84,.13,.042),(.11,.99,.055,.018),(.19,1.10,-.13,.003)]]
for i,p in enumerate(branches):
    tube(p,25,14).finish("Root | branch %02d"%i,bark)

# Narrow raised bark seams and fissures break up the broad coloured surface.
seams=Surface()
for i in range(65):
    t0=R.uniform(.015,.92); span=R.uniform(.025,.12)
    angle=R.uniform(0,math.tau)
    if .36 < t0 < .62: continue
    col=mix(DARK,MID,R.uniform(.05,.45)) if i%3 else mix(MID,LIGHT,.53)
    start=len(seams.v)
    for k in range(7):
        u=k/6; t=min(.998,t0+span*u)
        a=angle+.06*math.sin(u*4+i)
        w=.022*math.sin(math.pi*u)
        for side in [-1,1]:
            p,n,_,_=bark_surface(main,t,a+side*w,True)
            seams.vert(p+n*.0001,col)
    for k in range(6):
        a=start+k*2; seams.face(a,a+2,a+3,a+1)
seams.finish("Root | bark fissures",bark)

def ellipsoid(s,center,axes,scale,col,segments=8,rings=4):
    # Axes form a right handed local frame.
    start=len(s.v)
    for i in range(rings+1):
        v=math.pi*(.001+(1-.002)*i/rings)
        for j in range(segments):
            u=math.tau*j/segments
            p=center+axes[0]*(scale[0]*math.sin(v)*math.cos(u))+axes[1]*(scale[1]*math.sin(v)*math.sin(u))+axes[2]*(scale[2]*math.cos(v))
            s.vert(p,col)
    for i in range(rings):
        for j in range(segments):
            a=start+i*segments+j; b=start+i*segments+(j+1)%segments
            s.face(a,a+segments,b+segments,b)

# A continuous velvety mat follows the bark ridges. Its irregular edges
# taper into bare wood and never cover the measured handhold.
matting=Surface()
for t0,t1 in [(.025,.335),(.665,.98)]:
    start=len(matting.v)
    rows=55; cols=9
    for i in range(rows):
        u=i/(rows-1); t=t0+(t1-t0)*u
        taper=math.sin(math.pi*u)**.38
        center=math.pi*.5+.12*math.sin(17*t)
        span=taper*(.92+.12*math.sin(85*t)+.06*math.sin(173*t))
        for j in range(cols):
            v=j/(cols-1)
            angle=center+(2*v-1)*span
            p,n,under,_=bark_surface(main,t,angle,True)
            edge=math.sin(math.pi*v)**.6*taper
            grain=noise.noise(Vector((t*81,v*12,3.4)))
            p+=n*(-.0015+edge*(.007+.003*grain))
            c=mix(MOSS0,MOSS1,.55+grain*.40)
            c=mix(c,MOSS2,max(0,grain)*.27)
            c=mix(under,c,ease(edge/.55))
            matting.vert(p,c)
    for i in range(rows-1):
        for j in range(cols-1):
            a=start+i*cols+j
            matting.face(a,a+cols,a+cols+1,a+1)
matting.finish("Moss | continuous ridges",moss)

# Low cushions follow the bark surface, fading below it at their margins.
cushions=Surface()
for cluster in range(26):
    t=R.choice([R.uniform(.02,.33),R.uniform(.68,.98)])
    a=R.uniform(.28,math.pi-.28)
    for j in range(R.randint(3,6)):
        tt=max(.012,min(.988,t+R.uniform(-.018,.018)))
        aa=a+R.uniform(-.2,.2)
        size=R.uniform(.007,.022)
        c=mix(MOSS0,MOSS1,R.uniform(.25,1))
        c=mix(c,MOSS2,R.uniform(0,.24))
        # Map the patch onto the existing bark instead of placing round stones.
        speed=(sample(main,min(1,tt+.001)).to_3d()-sample(main,max(0,tt-.001)).to_3d()).length/.002
        radius=max(.03,sample(main,tt)[3])
        dt=size/max(.1,speed)
        da=size/radius*R.uniform(.65,1.2)
        start=len(cushions.v); rings=3; sides=8
        for k in range(rings+1):
            u=max(.001,k/rings)
            for l in range(sides):
                ang=math.tau*l/sides
                uneven=1+.12*math.sin(3*ang+cluster)+.08*math.cos(5*ang+j)
                t1=max(.001,min(.999,tt+dt*u*math.cos(ang)*uneven))
                a1=aa+da*u*math.sin(ang)*uneven
                q,n,under,_=bark_surface(main,t1,a1,True)
                rise=(1-u*u)**2
                q+=n*(-.0008+size*.17*rise)
                cushions.vert(q,mix(under,c,ease(rise*1.8)))
        for k in range(rings):
            for l in range(sides):
                a0=start+k*sides+l; b0=start+k*sides+(l+1)%sides
                cushions.face(a0,a0+sides,b0+sides,b0)
cushions.finish("Moss | small cushions",moss)

# Tiny moss shoots, grouped in the cushions and away from the hand and ribbon.
shoots=Surface()
for i in range(1250):
    t=R.choice([R.uniform(.035,.33),R.uniform(.68,.965)])
    a=R.uniform(.35,math.pi-.35)
    p,n,_,tan=bark_surface(main,t,a,True)
    p+=n*.004
    direction=tan*R.uniform(-.004,.004)+n*R.uniform(.005,.013)
    side=n.cross(tan).normalized()*.0013
    c=mix(MOSS1,MOSS2,R.uniform(.1,.85))
    k=shoots.vert(p-side,MOSS0); shoots.vert(p+side,MOSS0); shoots.vert(p+direction,c)
    shoots.face(k,k+1,k+2)
shoots.finish("Moss | tips",moss,False)

plants=Surface()

def stem_line(s, points, width, col):
    # Rounded stems, tapered at the growing tip.
    start=len(s.v); sides=5
    for i,p in enumerate(points):
        tangent=(points[min(i+1,len(points)-1)]-points[max(0,i-1)]).normalized()
        ref=Vector((1,0,0)) if abs(tangent.x)<.85 else Vector((0,1,0))
        a=tangent.cross(ref).normalized()
        b=tangent.cross(a).normalized()
        r=width*(1-.42*i/max(1,len(points)-1))
        for j in range(sides):
            t=math.tau*j/sides
            s.vert(p+r*(a*math.cos(t)+b*math.sin(t)),col)
    for i in range(len(points)-1):
        for j in range(sides):
            a=start+i*sides+j
            b=start+i*sides+(j+1)%sides
            s.face(a,b,b+sides,a+sides)

def fleshy_leaf(s,base,d,width,col,heart=False,petal=False,fern=False):
    # A closed leaf with a raised midrib, curved margins and rounded underside.
    up=Vector((0,0,1))
    side=d.cross(up).normalized()
    normal=side.cross(d.normalized()).normalized()
    start=len(s.v); rows=3 if fern else 7; sides=4 if fern else (6 if heart else 8)
    for i in range(rows+1):
        u=i/rows
        # Broad distal lobes on clover; long spoon shape on daisy rays.
        shape=max(.015,math.sin(math.pi*u)**(.48 if heart else .65))
        if heart: shape*=.45+1.02*u
        center=base+d*u+normal*(width*(.55 if petal else .24)*math.sin(math.pi*u))
        for j in range(sides):
            a=math.tau*j/sides
            v=math.cos(a)
            # Notch the far edge of the clover between its two lobes.
            notch= .30*math.exp(-((u-.97)/.13)**2)*(1-abs(v)) if heart else 0
            pos=center + side*(width*shape*v) + normal*(width*shape*(.18*math.sin(a)-.13*abs(v)))
            pos-=d*notch
            tint=mix(col,MOSS2,.20*(1-abs(v))) if not petal else mix(col,color("fff3dd"),.24*u)
            if math.sin(a)<0: tint=mix(tint,MOSS0 if not petal else color("d9b98d"),.17)
            s.vert(pos,tint)
    for i in range(rows):
        for j in range(sides):
            a=start+i*sides+j; b=start+i*sides+(j+1)%sides
            s.face(a,b,b+sides,a+sides)
    s.face(*reversed(range(start,start+sides)))
    s.face(*range(start+rows*sides,start+(rows+1)*sides))
    if heart:
        vein=[base+d*u+normal*(width*(.24*math.sin(math.pi*u)+.20*math.sin(math.pi*u)**.48))
              for u in [.08,.27,.48,.69,.82]]
        stem_line(s,vein,width*.045,mix(col,MOSS2,.48))

# Clover leaflets grow in threes and catch light on the folded central veins.
for t,a in [(.08,1.3),(.15,1.9),(.22,.85),(.29,2.1),(.69,1.9),(.75,1.2),(.84,1.3),(.91,1.8)]:
    p,n,_,_=bark_surface(main,t,a,True)
    for cluster in range(2):
        top=p+n*.002+Vector((R.uniform(-.012,.012),R.uniform(-.012,.012),R.uniform(.018,.035)))
        stem_line(plants,[p,p.lerp(top,.55)+Vector((.003,0,0)),top],.0009,MOSS1)
        for j in range(3):
            ang=j*math.tau/3+cluster*.7
            d=Vector((math.cos(ang)*.020,math.sin(ang)*.020,.006))
            fleshy_leaf(plants,top,d,.0085,mix(MOSS1,MOSS2,.12),heart=True)

# Curving fern rachises carry pairs of folded, overlapping leaflets.
for t,a in [(.13,1.1),(.28,1.55),(.70,1.6),(.87,1.2)]:
    p,n,_,_=bark_surface(main,t,a,True)
    for j in range(3):
        ang=R.uniform(0,math.tau)
        d=Vector((math.cos(ang),math.sin(ang),0))
        side=Vector((-d.y,d.x,0))
        path=[p+d*(u*.078)+Vector((0,0,math.sin(u*2.0)*.055)) for u in [k/7 for k in range(8)]]
        stem_line(plants,path,.00115,MOSS2)
        for k in range(1,8):
            u=k/8; root=p+d*(u*.078)+Vector((0,0,math.sin(u*2.0)*.055))
            for sign in [-1,1]:
                dv=d*.016+side*(sign*.027*(1-u*.78))+Vector((0,0,.004))
                fleshy_leaf(plants,root,dv,.0060*(1-u*.45),mix(MOSS1,MOSS2,.22),fern=True)

# Cream daisies have cupped rays, pollen grains and a few unopened buds.
for index,(t,a) in enumerate([(.17,1.15),(.25,1.65),(.30,1.25),(.69,1.35),(.77,1.0),(.86,1.65)]):
    p,n,_,_=bark_surface(main,t,a,True)
    h=R.uniform(.040,.064)
    tip=p+Vector((R.uniform(-.008,.012),R.uniform(-.006,.006),h))
    stem_line(plants,[p,p.lerp(tip,.5)+Vector((.003,0,0)),tip],.00125,MOSS1)
    size=R.uniform(.014,.020)
    tilt=Vector((R.uniform(-.16,.16),R.uniform(-.16,.16),0))
    for j in range(10):
        ang=math.tau*j/10+index*.2
        d=Vector((math.cos(ang),math.sin(ang),0))
        d=(d+Vector((0,0,d.dot(tilt)+.17)))*size
        fleshy_leaf(plants,tip+d*.18,d*.87,size*.24,color("f4ebd4"),petal=True)
    ellipsoid(plants,tip+Vector((0,0,.0015)),(Vector((1,0,0)),Vector((0,1,0)),Vector((0,0,1))),
              (.0055,.0055,.0045),color("d9a745"),12,5)
    for j in range(9):
        ang=math.tau*j/9
        q=tip+Vector((.0038*math.cos(ang),.0038*math.sin(ang),.0044))
        ellipsoid(plants,q,(Vector((1,0,0)),Vector((0,1,0)),Vector((0,0,1))),
                  (.0009,.0009,.0013),color("edc763"),5,3)
    if index%2==0:
        bud=p+Vector((-.012,.009,h*.68))
        stem_line(plants,[p,p.lerp(bud,.55),bud],.00095,MOSS1)
        ellipsoid(plants,bud,(Vector((1,0,0)),Vector((0,1,0)),Vector((0,0,1))),
                  (.0035,.0035,.0055),mix(MOSS1,color("f4ebd4"),.55),8,4)
plants.finish("Plants | clover, fern and daisies",leaf)

# The ribbon is authored separately and shares this scene and coordinate system.
runpy.run_path(str(HERE/"ribbon.py"))["build_ribbon"]()
scene["asset_id"]="world.root + world.ribbon"
scene["coordinate_contract"]="X east, Y north, Z up, metres; origin landing (-120,0,40) cm"
scene["grip_local_m"]=(0.0,0.0,.18)
scene.render.engine="CYCLES"
bpy.ops.object.select_all(action="DESELECT")
bpy.context.view_layer.objects.active=None
bpy.context.preferences.filepaths.save_version = 0
args.blend.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.wm.save_as_mainfile(filepath=str(args.blend.resolve()))
OUT.parent.mkdir(parents=True,exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(OUT),export_format="GLB",export_yup=True,
                          export_apply=True,export_animations=True,
                          export_vertex_color="MATERIAL")
meshes=[ob for ob in scene.objects if ob.type=="MESH"]
tris=sum(len(p.vertices)-2 for ob in meshes for p in ob.data.polygons)
print("ROOT_EXPORT",len(meshes),"meshes",tris,"triangles",len(bpy.data.materials),"materials",OUT.stat().st_size,"bytes")
