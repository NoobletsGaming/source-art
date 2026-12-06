---
name: strawberry-hollow-flowers
description: Create or refine Strawberry Hollow flowers, foliage clusters and meadow variants in Blender, then review placement and wind in Godot.
---

# Strawberry Hollow flowers

## Blender

For a new First Steps flower, open [Valley Flora](../../../resources/environment/woodland/valley_flora/ValleyFlora.blend), measure a neighbouring species and compare the [flower palette and folded petals](../../../docs/art-direction.md). Give the new cluster its own name. Place the root at ground contact and keep enough local height for anchored wind. Check the stem gesture and cluster outline from the path.

For a refinement, verify the exact source object. The arching bellflower uses [this FBX](../../../resources/environment/woodland/valley_flora/SM_Crossing_ArchingBellflowers.fbx). The family master contains the regular Valley Flora objects. Preserve UVs, slot names, normal orientation and two-sided leaves. Reopen the saved source and check its images.

## Game handoff

From the sibling game run Blender 5.3 with `--background --python tools/export_woodland_assets.py -- --source-root ../source-art/resources --output-root <scratch>` (substitute a directory for the placeholder). Import the trial into a game copy. Place through Scene Builder and check scale beside Chibi, sloped contact, wind, save and reopen. Compare a single plant with a repeated meadow patch in Forward Mobile. Record plant counts, triangles, surfaces and frame cost for the same patch.
