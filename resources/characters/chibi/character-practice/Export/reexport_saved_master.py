"""Export the packaged Revision 21 master as a static, skinned GLB."""
import sys

import bpy

output = sys.argv[sys.argv.index("--") + 1]
scene = bpy.data.scenes["Scene"]
rig = bpy.data.objects["Armature"]
rig.data.pose_position = "REST"
bpy.ops.object.select_all(action="DESELECT")

for obj in scene.objects:
    if obj == rig or obj.type == "MESH":
        obj.select_set(True)

bpy.context.view_layer.objects.active = rig
result = bpy.ops.export_scene.gltf(
    filepath=output,
    export_format="GLB",
    use_selection=True,
    export_yup=True,
    export_apply=True,
    export_skins=True,
    export_animations=False,
    export_morph=False,
    export_lights=False,
    export_cameras=False,
    export_leaf_bone=False,
    export_rest_position_armature=True,
    export_all_influences=False,
    export_all_vertex_colors=False,
    export_image_format="AUTO",
)
if result != {"FINISHED"}:
    raise RuntimeError(f"GLB export failed: {result}")
