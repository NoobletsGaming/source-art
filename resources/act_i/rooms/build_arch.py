"""Build the inside face of the arched entry casing in Blender 5.2."""
from pathlib import Path
import bpy, math, sys

game=Path(sys.argv[sys.argv.index("--")+1])
source=Path(__file__).resolve().parent
out=game/"features/houses/family_house/rooms"
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)

def paint(name, rgb):
    color=[int(rgb[i:i+2],16)/255 for i in (0,2,4)]
    color=[c/12.92 if c<.04045 else ((c+.055)/1.055)**2.4 for c in color]
    m=bpy.data.materials.new(name)
    m.diffuse_color=(*color,1)
    m.use_nodes=True
    p=m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value=(*color,1)
    p.inputs["Roughness"].default_value=.72
    return m

cream=paint("Warm painted casing","dfc697")
bead=paint("Casing bead","f3e2ae")
objects=[]
def extrude(poly, back, front, material):
    # Input points are in the east/up plane. Positive Y faces the room.
    n=len(poly)
    area=sum(poly[i][0]*poly[(i+1)%n][1]-poly[(i+1)%n][0]*poly[i][1] for i in range(n))
    if area > 0: poly=list(reversed(poly))
    verts=[(x,y,z) for y in (back,front) for x,z in poly]
    faces=[tuple(reversed(range(n))),tuple(range(n,2*n))]
    for i in range(n):
        j=(i+1)%n
        faces.append((i,j,j+n,i+n))
    mesh=bpy.data.meshes.new("Painted casing")
    mesh.from_pydata(verts,[],faces)
    mesh.update()
    ob=bpy.data.objects.new("Painted casing",mesh)
    bpy.context.collection.objects.link(ob)
    ob.data.materials.append(material)
    objects.append(ob)

def rect(x1,x2,z1,z2,back,front,mat):
    extrude([(x1,z1),(x2,z1),(x2,z2),(x1,z2)],back,front,mat)

# Mount at (3, .17, 0) in survey coordinates. The front sits north of the
# exterior spandrel and covers the rectangular opening without changing it.
# One continuous surround avoids seams across the painted spandrels.
arc=[(.60*math.cos(math.pi-i*math.pi/48),1.60+.60*math.sin(math.pi-i*math.pi/48)) for i in range(49)]
outline=[(-.77,0),(-.60,0)]+arc+[(.60,0),(.77,0),(.77,2.38),(-.77,2.38)]
extrude(outline,-.065,.085,cream)
for side in (-1,1):
    a,b=sorted((side*.60,side*.78))
    rect(a,b,0,.24,-.06,.10,cream)
# A raised bead follows the inner arch and jambs.
outer=[(.635*math.cos(math.pi-i*math.pi/48),1.60+.635*math.sin(math.pi-i*math.pi/48)) for i in range(49)]
inner=[(.605*math.cos(math.pi-i*math.pi/48),1.60+.605*math.sin(math.pi-i*math.pi/48)) for i in range(49)]
extrude(outer+list(reversed(inner)),.085,.098,bead)
for side in (-1,1):
    a,b=sorted((side*.605,side*.635))
    rect(a,b,.24,1.60,.085,.098,bead)
rect(-.78,.78,2.36,2.40,-.05,.098,bead)

# Batch by paint for a small number of draw calls.
groups={material:[ob for ob in objects if ob.data.materials[0]==material] for material in (cream,bead)}
for material,selected in groups.items():
    bpy.ops.object.select_all(action="DESELECT")
    for ob in selected: ob.select_set(True)
    bpy.context.view_layer.objects.active=selected[0]
    bpy.ops.object.join()
    ob=bpy.context.object
    ob.name=material.name
    bevel=ob.modifiers.new("Soft edges","BEVEL")
    bevel.width=.003
    bevel.segments=2
    bpy.ops.object.modifier_apply(modifier=bevel.name)

bpy.ops.object.select_all(action="SELECT")
bpy.ops.wm.save_as_mainfile(filepath=str(source/"entry_arch.blend"))
bpy.ops.export_scene.gltf(filepath=str(out/"entry_arch.glb"),export_format="GLB",use_selection=True)
