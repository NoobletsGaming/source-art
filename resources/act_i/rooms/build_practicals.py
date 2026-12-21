"""Build the house's brass and opal ceiling fixtures. Run with Blender 5.2."""
from pathlib import Path
import bpy, math, sys

game = Path(sys.argv[sys.argv.index("--")+1])
source = Path(__file__).resolve().parent
out = game / "features/houses/family_house/rooms"
out.mkdir(parents=True, exist_ok=True)
bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)

def material(name, color, metal, rough, emission=0):
    m = bpy.data.materials.new(name)
    m.diffuse_color = (*color, 1)
    m.use_nodes = True
    p = m.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*color, 1)
    p.inputs["Metallic"].default_value = metal
    p.inputs["Roughness"].default_value = rough
    p.inputs["Emission Color"].default_value = (*color, 1)
    p.inputs["Emission Strength"].default_value = emission
    return m

brass = material("Aged brass", (.38,.21,.068), .72, .32)
shadow = material("Bronze recess", (.16,.083,.025), .65, .4)
opal = material("Warm opal glass", (.86,.65,.34), .05, .35, .32)

def assign(obj, mat):
    obj.data.materials.append(mat)
    return obj

def cylinder(radius, depth, z, mat):
    bpy.ops.mesh.primitive_cylinder_add(vertices=32, radius=radius, depth=depth, location=(0,0,z))
    obj = assign(bpy.context.object, mat)
    bevel = obj.modifiers.new("Rounded rim", "BEVEL")
    bevel.width = min(.008, depth*.22)
    bevel.segments = 3
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    return obj

def ring(radius, wire, z, mat):
    bpy.ops.mesh.primitive_torus_add(major_radius=radius, minor_radius=wire, major_segments=48,
                                    minor_segments=8, location=(0,0,z))
    return assign(bpy.context.object, mat)

def shade(profile, radius_flutes=0):
    vertices, faces = [], []
    count = 96
    for radius, z in profile:
        for i in range(count):
            a = i*math.tau/count
            r = radius * (1 + radius_flutes*math.cos(a*24))
            vertices.append((r*math.cos(a),r*math.sin(a),z))
    for row in range(len(profile)-1):
        for i in range(count):
            j = (i+1)%count
            faces.append((row*count+i,row*count+j,(row+1)*count+j,(row+1)*count+i))
    mesh = bpy.data.meshes.new("Fluted opal")
    mesh.from_pydata(vertices,[],faces)
    mesh.update()
    obj = bpy.data.objects.new("Fluted opal",mesh)
    bpy.context.collection.objects.link(obj)
    assign(obj,opal)
    for f in mesh.polygons:
        f.use_smooth = True

def save(name):
    # Keep the pieces separate in the source master for easy editing.
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.wm.save_as_mainfile(filepath=str(source/(name+".blend")))
    bpy.ops.export_scene.gltf(filepath=str(out/(name+".glb")), export_format="GLB", use_selection=True)
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.object.delete(use_global=False)

# Origins are at the ceiling and all geometry hangs below the origin.
cylinder(.15,.035,-.018,brass)
ring(.126,.012,-.04,shadow)
cylinder(.045,.08,-.075,brass)
cylinder(.018,.43,-.31,brass)
ring(.045,.012,-.51,brass)
cylinder(.075,.06,-.54,brass)
# The profile runs from the lower lip to the top socket.
shade([(.04,-.78),(.13,-.77),(.21,-.73),(.25,-.67),(.26,-.62),(.24,-.585),(.17,-.56),(.065,-.55)],.012)
ring(.247,.012,-.63,brass)
cylinder(.035,.045,-.78,brass)
save("dining_pendant")

cylinder(.19,.045,-.0225,brass)
ring(.163,.012,-.051,shadow)
shade([(.025,-.20),(.10,-.19),(.16,-.16),(.18,-.11),(.17,-.065),(.145,-.045)],.01)
ring(.172,.012,-.065,brass)
cylinder(.03,.045,-.205,brass)
save("flush_light")
