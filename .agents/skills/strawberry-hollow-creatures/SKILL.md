---
name: strawberry-hollow-creatures
description: Model, rig, animate and refine Strawberry Hollow fairies, insects and other creatures using Blender and a Godot playback check.
---

# Strawberry Hollow creatures

## Blender

Inspect [Pip’s master](../../../resources/characters/pip/PipFairy.blend) for fairy proportions and [the two animation inputs](../../../resources/characters/pip/animation) for motion. For an insect, start from the species’ body and leg arrangement. Save a matched view of the original pose before adjusting a rigged mesh. Check face direction, wing separation and limb clearance at hover, extension and recovery. Inspect skin weights through the whole clip.

Inventory the armature, skinned meshes, named actions, scene units and images. Export the intended rig and clips to scratch and reopen the result. Compare posed bounds, bones, clip names and the close and gameplay-size silhouette with the baseline. [Pip silhouette reference](../../../docs/art-direction.md)


For Act I, use the [reference lookup](../../../docs/act-i-handoff.md) and the
approved K1 Pip reference. Preserve plum curls, one blossom on her left,
yellow petals and four leaf wings. Use spider B's two eyes and eight short
rounded paws. Keep C for a possible future accessibility setting.

## Game handoff

The legacy Pip source uses centimetre coordinates. Its 0.01 visual wrapper
converts those units once. It does not establish a 4 cm standing height.
Measure neutral soles to crown, excluding hair ornaments and wings, beside
5 cm Chibi on the same plane. Record the raw length, unit conversion and
remaining fit factor. Keep the actor root in metres. Check the imported
front against the actor's -Z direction before applying the legacy 180° yaw.

Preserve the mesh and rig together. Play hover → celebrate → hover in the
actual actor scene. Check ground contact, wing clearance and both seated
eyelines. The seats are 12 cm apart. Pip moves to the 7 cm web before the
spider nudges one bead and she matches its spacing. Test the separate hiding
leaf and retreat. Review spider motion and web imagery with sensitive players
before claiming an accessibility benefit. Record transitions, surfaces,
renderer and viewport.
