"""Build the family home interior kit. Blender 5.2: -b -P build_rooms.py -- GAME_ROOT.
Coordinates are east, north, up in metres. Each exported origin is its floor centre.
"""
import bpy, math, sys, random
from mathutils import Vector
from pathlib import Path

game=Path(sys.argv[sys.argv.index("--")+1])
src=Path(__file__).resolve().parent
out=game/"features/houses/family_house/rooms"
out.mkdir(parents=True,exist_ok=True)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)

def mat(name,hex,rough=.72,metal=0):
    rgb=[int(hex[i:i+2],16)/255 for i in (0,2,4)]
    rgb=[v/12.92 if v<.04045 else ((v+.055)/1.055)**2.4 for v in rgb]
    m=bpy.data.materials.new(name); m.diffuse_color=(*rgb,1); m.use_nodes=True
    p=m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value=(*rgb,1)
    p.inputs["Roughness"].default_value=rough
    p.inputs["Metallic"].default_value=metal
    return m
wood=mat("Honey oak","B87737"); light=mat("Oak sunlit edges","CE914C")
dark=mat("Oak end grain","92552C"); grain=mat("Quiet growth rings","A66A31")
floorcols=[mat("Oak board %02d"%i,c) for i,c in enumerate(["BD803E","C28A49","C58A46","B77A39","C99150","BE8443"])]
sage=mat("Celadon enamel","879363"); inset=mat("Enamel recessed panel","758153")
fabric=mat("Sage woven upholstery","77805B",.94); welt=mat("Sage piping","636E4B",.92)
pillow=mat("Oat linen","E1BF86",.95); throw=mat("Cream wool","E3B984",.98)
wool=mat("Wool ribs","D2A56F",.97)
cream=mat("Warm limestone","E2C69A",.65); ivory=mat("Painted cream","E5C995")
brass=mat("Aged brass","B78540",.32,.72)
iron=mat("Enamel charcoal","373933",.36,.22); glass=mat("Smoky oven glass","52554B",.23,.25)
steel=mat("Brushed nickel","A89B7F",.38,.65)
objects=[]
def finish(o,m):
    o.data.materials.append(m); objects.append(o); return o
def box(loc,dim,m,b=.025,rot=None):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc)
    o=bpy.context.object; o.dimensions=dim
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if rot: o.rotation_euler=rot
    if b:
        mod=o.modifiers.new("Soft edges","BEVEL"); mod.width=min(b,min(dim)*.46); mod.segments=3
        bpy.ops.object.modifier_apply(modifier=mod.name)
        mod=o.modifiers.new("Face normals","WEIGHTED_NORMAL")
        bpy.ops.object.modifier_apply(modifier=mod.name)
    return finish(o,m)
def ball(loc,scale,m):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=16,ring_count=8,location=loc)
    o=bpy.context.object; o.scale=scale
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    for f in o.data.polygons: f.use_smooth=True
    return finish(o,m)
def tube(points,r,m):
    cu=bpy.data.curves.new("Moulding","CURVE"); cu.dimensions="3D"; cu.resolution_u=1
    cu.bevel_depth=r; cu.bevel_resolution=2; cu.resolution_u=1
    sp=cu.splines.new("POLY"); sp.points.add(len(points)-1)
    for p,v in zip(sp.points,points): p.co=(*v,1)
    o=bpy.data.objects.new("Moulding",cu); bpy.context.collection.objects.link(o)
    bpy.ops.object.select_all(action="DESELECT"); o.select_set(True); bpy.context.view_layer.objects.active=o
    bpy.ops.object.convert(target="MESH"); return finish(bpy.context.object,m)
def rod(a,b,r,m): return tube([a,b],r,m)
def rounded_loop(cx,cy,z,w,d,r):
    pts=[]
    for x,y,a in ((cx+w/2-r,cy+d/2-r,0),(cx-w/2+r,cy+d/2-r,90),(cx-w/2+r,cy-d/2+r,180),(cx+w/2-r,cy-d/2+r,270)):
        for k in range(6):
            t=math.radians(a+k*90/5); pts.append((x+r*math.cos(t),y+r*math.sin(t),z))
    return pts+[pts[0]]
def emit(name):
    global objects
    selected=sys.argv[sys.argv.index("--")+2:]
    if selected and name not in selected:
        bpy.ops.object.select_all(action="SELECT"); bpy.ops.object.delete(use_global=False)
        objects=[]
        return
    # Join by material to keep runtime draw calls low.
    groups={}
    for o in objects: groups.setdefault(o.data.materials[0].name,[]).append(o)
    for key,obs in groups.items():
        bpy.ops.object.select_all(action="DESELECT")
        for o in obs: o.select_set(True)
        bpy.context.view_layer.objects.active=obs[0]
        if len(obs)>1: bpy.ops.object.join()
        o=bpy.context.object; o.name=name+"_"+key
        bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.wm.save_as_mainfile(filepath=str(src/(name+".blend")))
    bpy.ops.export_scene.gltf(filepath=str(out/(name+".glb")),export_format="GLB",use_selection=True,export_yup=True)
    bpy.ops.object.select_all(action="SELECT"); bpy.ops.object.delete(use_global=False)
    objects=[]

def flooring(w,d):
    rng=random.Random(19); rows=round(d/.23); dy=d/rows
    me=bpy.data.meshes.new("Underlay"); me.from_pydata([(-w/2,-d/2,-.012),(w/2,-d/2,-.012),(w/2,d/2,-.012),(-w/2,d/2,-.012)],[],[(0,1,2,3)]); me.update()
    o=bpy.data.objects.new("Underlay",me); bpy.context.collection.objects.link(o); finish(o,dark)
    for j in range(rows):
        y=-d/2+(j+.5)*dy
        x=-w/2; first=True
        while x<w/2-.001:
            length=min((1.15+(j%4)*.33) if first else rng.uniform(1.75,2.65),w/2-x)
            if length<.001: break
            cx=x+length/2
            # Only the exposed face and a shallow bevel are needed. The
            # underlay closes the seams without duplicating hidden faces.
            a=(length-.004)/2; b=(dy-.003)/2; e=.002
            verts=[(cx-a,y-b,-.004),(cx+a,y-b,-.004),(cx+a,y+b,-.004),(cx-a,y+b,-.004),
                   (cx-a+e,y-b+e,0),(cx+a-e,y-b+e,0),(cx+a-e,y+b-e,0),(cx-a+e,y+b-e,0)]
            faces=[(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
            me=bpy.data.meshes.new("Board face"); me.from_pydata(verts,[],faces); me.update()
            o=bpy.data.objects.new("Board face",me); bpy.context.collection.objects.link(o); finish(o,rng.choice(floorcols))
            # A few fine tapered grain strokes, sunk nearly flush.
            if length>.35:
                for k in range(2):
                    cy=y+rng.uniform(-dy*.34,dy*.34)
                    x0=x+rng.uniform(.03,length*.23); span=length*rng.uniform(.35,.70)
                    verts=[]; faces=[]
                    for q in range(9):
                        t=q/8; yy=cy+.008*math.sin(t*math.pi*1.5+k)
                        rr=.0015*math.sin(math.pi*t)
                        verts.extend([(x0+span*t,yy-rr,.0003),(x0+span*t,yy+rr,.0003)])
                        if q: faces.append((2*q-2,2*q,2*q+1,2*q-1))
                    me=bpy.data.meshes.new("Grain"); me.from_pydata(verts,[],faces); me.update()
                    o=bpy.data.objects.new("Grain",me); bpy.context.collection.objects.link(o); finish(o,grain)
            x+=length; first=False
for name,w,d in (("floor_ground",10,8),("floor_upper",10,6.44),("floor_west",1.08,1.56),("floor_east",4.54,1.56)):
    flooring(w,d); emit(name)

# Door local front is south, with a recessed two panel face on both sides.
for name,w in (("door_narrow",.95),("door_wide",1.2)):
    box((0,0,1.09),(w,.085,2.18),wood,.018)
    for s in (-1,1):
        for z,h in ((.55,.72),(1.58,.94)):
            box((0,s*.045,z),(w-.19,.018,h),dark,.018)
            box((0,s*.056,z),(w-.24,.018,h-.06),wood,.018)
        ball((w*.36,s*.105,1.04),(.063,.063,.063),brass)
        box((w*.36,s*.048,1.04),(.075,.025,.16),brass,.025)
    emit(name)

# Stair treads follow the existing collision ramp and retain its precise rise.
for i in range(17):
    x=(i+.5)*.25; z=(i+1)*3/18
    box((x,0,z/2-.015),(.25,1.08,z-.03),ivory,.007)
    box((x-.012,0,z-.025),(.276,1.10,.05),light,.013)
for y in (-.55,.55):
    rod((0,y,.92),(4.25,y,3.92),.045,wood)
    for i in range(7):
        t=i/6; x=4.25*t; z=3*t
        box((x,y,z+.46),(.067,.067,.92),ivory,.009)
        if i in (0,6):
            box((x,y,z+.47),(.13,.13,.94),ivory,.016)
            box((x,y,z+.94),(.19,.19,.09),light,.022)
emit("stair_flight")
for i in range(15):
    x=-2.225+i*4.45/14
    box((x,0,.47),(.055,.055,.94),ivory,.008)
for x in (-2.225,2.225):
    box((x,0,.48),(.13,.13,.96),ivory,.016)
box((0,0,.95),(4.58,.12,.09),wood,.025)
emit("landing_guard")

# Sofa faces local -Y. Scene rotates it toward west.
box((0,0,.23),(2.30,.85,.28),fabric,.075)
for x in (-.96,.96):
    for y in (-.30,.30): box((x,y,.09),(.13,.13,.18),wood,.035)
box((0,.32,.62),(2.24,.20,.67),fabric,.075)
for x in (-1.05,1.05):
    box((x,0,.47),(.20,.88,.62),fabric,.08)
for x in (-.67,0,.67):
    box((x,-.06,.47),(.65,.68,.22),fabric,.09)
    tube(rounded_loop(x,-.06,.49,.648,.678,.08),.009,welt)
    box((x,.23,.76),(.65,.23,.47),fabric,.085,(math.radians(8),0,0))
# Soft pillows: two inflated cloth panels meet at a narrow welt.
def cushion(cx,cy,cz,angle):
    verts=[]; faces=[]; N=12
    for side in (-1,1):
        for i in range(N+1):
            u=-1+2*i/N
            for j in range(N+1):
                v=-1+2*j/N
                # Pull corners inward and inflate the centre of each panel.
                xx=.18*u*(1-.09*abs(v)**6)
                zz=.18*v*(1-.09*abs(u)**6)
                yy=side*(.012+.080*(1-u*u)**.55*(1-v*v)**.55)
                x=xx*math.cos(angle)-zz*math.sin(angle)
                z=xx*math.sin(angle)+zz*math.cos(angle)
                verts.append((cx+x,cy+yy+.22*z,cz+z))
        off=0 if side==-1 else (N+1)**2
        for i in range(N):
            for j in range(N):
                k=off+i*(N+1)+j
                f=(k,k+1,k+N+2,k+N+1)
                faces.append(f if side==1 else tuple(reversed(f)))
    me=bpy.data.meshes.new("Inflated linen"); me.from_pydata(verts,[],faces); me.update()
    o=bpy.data.objects.new("Inflated linen",me); bpy.context.collection.objects.link(o)
    for f in me.polygons: f.use_smooth=True
    finish(o,pillow)
    pts=[]
    for u,v in [(-1,-1+2*k/12) for k in range(13)]+[(-1+2*k/12,1) for k in range(1,13)]+[(1,1-2*k/12) for k in range(1,13)]+[(1-2*k/12,-1) for k in range(1,13)]:
        xx=.18*u*(1-.09*abs(v)**6); zz=.18*v*(1-.09*abs(u)**6)
        x=xx*math.cos(angle)-zz*math.sin(angle); z=xx*math.sin(angle)+zz*math.cos(angle)
        pts.append((cx+x,cy+.22*z,cz+z))
    tube(pts,.007,wool)
cushion(-.78,.04,.755,-.16)
cushion(-.48,-.09,.745,.16)
# The wool follows the outside of the arm; ribs run across its width.
verts=[]; faces=[]
profile=[(.72,.63),(.83,.75),(.94,.81),(1.10,.81),(1.17,.75),(1.19,.60),(1.20,.40),(1.20,.27)]
for i in range(43):
    t=i/42*(len(profile)-1); k=min(int(t),len(profile)-2); f=t-k
    xx=profile[k][0]*(1-f)+profile[k+1][0]*f
    zz=profile[k][1]*(1-f)+profile[k+1][1]*f
    for j in range(33):
        y=-.36+j*.022
        ripple=.006*math.cos(j*math.pi*.75)
        verts.append((xx+ripple*max(0,(t-3)/4),y,zz+ripple))
        if i and j:
            q=i*33+j; faces.append((q-18-16,q-1,q,q-33))
me=bpy.data.meshes.new("Wool drape"); me.from_pydata(verts,[],faces); me.update()
o=bpy.data.objects.new("Wool drape",me); bpy.context.collection.objects.link(o)
for f in me.polygons: f.use_smooth=True
finish(o,throw)
for j in range(16):
    y=-.35+j*.044
    rod((1.20,y,.275),(1.20,y,.20),.006,wool)
emit("sofa")

def table(w,d,h,low=False):
    box((0,0,h-.045),(w,d,.09),light,.035)
    box((0,0,h-.13),(w-.14,d-.14,.11),wood,.018)
    for x in (-w/2+.12,w/2-.12):
        for y in (-d/2+.12,d/2-.12):
            box((x,y,(h-.13)/2),(.075,.075,h-.13),wood,.018)
    # Subtle grain on the top.
    for j in range(7):
        y=-d*.39+j*d*.13
        tube([(-w*.42+w*.84*k/12,y+.008*math.sin(k*.7+j),h+.0005) for k in range(13)],.0014,grain)
table(1.5,.68,.55,True); emit("coffee_table")
table(1.7,1,.74); emit("dining_table")
# Windsor chair with a curved crest and individual spindles.
box((0,0,.44),(.43,.43,.085),wood,.045)
for x in (-.16,.16):
    for y in (-.15,.15): rod((x*1.2,y*1.2,.025),(x,y,.43),.026,wood)
for x in (-.17,.17): rod((x,.16,.43),(x*1.1,.19,.90),.022,wood)
for x in (-.085,0,.085): rod((x,.16,.46),(x,.19,.85),.012,light)
tube([(x,.19,.86+.035*math.cos(x/.20*math.pi/2)) for x in [-.20+i*.4/16 for i in range(17)]],.032,wood)
emit("dining_chair")
# Low console, screen sits on its flat top.
box((0,0,.60),(1.5,.66,.10),light,.025)
box((0,0,.36),(1.43,.59,.39),wood,.02)
for x in (-.48,0,.48):
    box((x,-.302,.37),(.45,.035,.31),dark,.015)
    box((x,-.324,.37),(.41,.027,.27),wood,.012)
    ball((x,-.35,.37),(.028,.025,.028),brass)
for x in (-.61,.61):
    for y in (-.23,.23): box((x,y,.09),(.075,.075,.18),dark,.013)
emit("tv_console")

# Kitchen base modules in local X; fronts face -Y.
def cabinet(x,w):
    box((x,0,.46),(w-.014,.65,.82),sage,.012)
    box((x,0,.065),(w-.05,.57,.13),inset,.008)
    box((x,-.336,.45),(w-.05,.036,.65),inset,.012)
    box((x,-.36,.45),(w-.15,.025,.55),sage,.012)
    ball((x+w*.27,-.405,.69),(.035,.035,.035),brass)
def counter(w):
    box((0,0,.92),(w+.04,.73,.09),cream,.018)
# North run: range between paired cupboard banks.
for x,w in ((-1.57,.78),(-.78,.78),(.83,.78),(1.62,.78)):
    cabinet(x,w)
box((.02,0,.46),(.79,.65,.88),steel,.02)
box((.02,-.335,.43),(.66,.035,.51),iron,.026)
box((.02,-.36,.42),(.53,.018,.32),glass,.018)
rod((-.25,-.41,.65),(.29,-.41,.65),.027,steel)
for x in (-.23,-.07,.09,.25): ball((x,-.36,.80),(.035,.035,.035),brass)
# Counter wings leave space for the range surface.
for x in (-1.175,1.205):
    box((x,0,.92),(1.57,.73,.09),cream,.018)
box((.02,0,.92),(.80,.69,.07),iron,.016)
for x in (-.17,.21):
    for y in (-.17,.17):
        tube([(x+.103*math.cos(t*math.tau/24),y+.103*math.sin(t*math.tau/24),.958) for t in range(25)],.009,steel)
emit("kitchen_range")
# East run with an inset sink. Length 3.55; local front -Y.
for x in (-1.47,-.88,.88,1.47): cabinet(x,.58)
box((0,0,.40),(1.17,.65,.72),sage,.015)
for x in (-.29,.29): cabinet(x,.58)
for x in (-1.20,1.20): box((x,0,.92),(1.15,.73,.09),cream,.015)
# Four rails around a genuinely recessed sink.
for y in (-.325,.325): box((0,y,.92),(1.25,.08,.09),cream,.012)
for x in (-.55,.55): box((x,0,.92),(.18,.59,.09),cream,.012)
box((0,0,.75),(.89,.55,.035),steel,.025)
for x in (-.44,.44): box((x,0,.83),(.035,.55,.17),steel,.012)
for y in (-.27,.27): box((0,y,.83),(.89,.035,.17),steel,.012)
ball((0,0,.773),(.045,.045,.008),iron)
tube([(0,.29,.96),(0,.29,1.21),(0,.26,1.29),(0,.18,1.32),(0,.10,1.29),(0,.08,1.22)],.027,brass)
for x in (-.12,.12): ball((x,.29,.98),(.038,.038,.037),brass)
emit("kitchen_sink")
# Refrigerator local front -Y.
box((0,0,.99),(.76,.70,1.93),ivory,.07)
for z,h in ((.68,1.25),(1.64,.61)):
    box((0,-.365,z),(.73,.085,h),cream,.05)
    rod((-.26,-.43,z-h*.27),(-.26,-.43,z+h*.27),.024,steel)
box((0,0,.045),(.69,.65,.09),iron,.012)
emit("fridge")
# Shoe rack with slatted shelves and paired leather shoes.
for x in (-.52,.52):
    for y in (-.24,.24): box((x,y,.25),(.07,.07,.50),wood,.014)
for z in (.13,.39):
    for y in (-.20,-.07,.07,.20): box((0,y,z),(1.12,.085,.055),light,.012)
for x,m in ((-.32,dark),(.18,sage)):
    for dx in (-.075,.075):
        ball((x+dx,-.025,.49),(.062,.14,.064),m)
        ball((x+dx,.065,.52),(.057,.063,.078),m)
emit("shoe_rack")
# A console sized moulding, scalable along its length for wall baseboards.
box((0,0,.5),(1,1,1),ivory,.08)
emit("trim")
