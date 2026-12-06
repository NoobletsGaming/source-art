---
name: strawberry-hollow-creatures
description: Model, rig, animate and refine Strawberry Hollow fairies, insects and other creatures using Blender and a Godot playback check.
---

# Strawberry Hollow creatures

## Blender

Inspect [Pip’s master](../../../resources/characters/pip/PipFairy.blend) for fairy proportions and [the two animation inputs](../../../resources/characters/pip/animation) for motion. For an insect, start from the species’ body and leg arrangement. Save a matched view of the original pose before adjusting a rigged mesh. Check face direction, wing separation and limb clearance at hover, extension and recovery. Inspect skin weights through the whole clip.

Inventory the armature, skinned meshes, named actions, scene units and images. Export the intended rig and clips to scratch and reopen the result. Compare posed bounds, bones, clip names and the close and gameplay-size silhouette with the baseline. [Pip silhouette reference](../../../docs/art-direction.md)

## Game handoff

Pip is authored in centimetres. Keep the actor root in metres and apply 0.01 once on the Godot visual child containing mesh and rig. Play hover → celebrate → hover in the actual actor scene. Check feet and wings against the ground and Chibi’s scale, then inspect a small group on Forward Mobile. Record the observed transitions, surfaces and viewport.
