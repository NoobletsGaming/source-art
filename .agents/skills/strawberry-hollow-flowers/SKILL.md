---
name: strawberry-hollow-flowers
description: Create or refine Strawberry Hollow flowers, foliage clusters and meadow variants in Blender, then review placement and wind in Godot.
---

# Strawberry Hollow flowers

## Blender

For a new First Steps flower, open [Valley Flora](../../../resources/environment/woodland/valley_flora/ValleyFlora.blend), measure a neighbouring species and compare the [flower palette and folded petals](../../../docs/art-direction.md). Give the new cluster its own name. Place the root at ground contact and keep enough local height for anchored wind. Check the stem gesture and cluster outline from the path.

For a refinement, verify the exact source object. The arching bellflower uses [this FBX](../../../resources/environment/woodland/valley_flora/SM_Crossing_ArchingBellflowers.fbx). The family master contains the regular Valley Flora objects. Preserve UVs, slot names, normal orientation and two-sided leaves. Reopen the saved source and check its images.

For Act I, follow the [reference lookup](../../../docs/act-i-handoff.md) and compare the approved tree and clover at scene scale before selecting a source.

## Game handoff

The woodland exporter documents Blender 5.3. Check the required build,
source layout and output paths in the sibling game before running
`--background --python tools/export_woodland_assets.py -- --source-root ../source-art/resources --output-root <scratch>`.
The 5.2.5 LTS scratch audit exported 52 models and 57 texture entries against
44 existing entries. Two strawberry recipes differed in vertex tint. Review
those differences with the export owner before replacing the library.

Import intended runtime files into a separate scratch game project. Use
Designer Mode for trusted placeables or instance the shared scene directly.
Check scale beside Chibi, sloped contact, wind, save and reopen. Compare a
single plant with a repeated patch in Forward Mobile. Record plant counts,
triangles, surfaces and frame cost for the same patch.
