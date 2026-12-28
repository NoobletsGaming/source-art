---
name: strawberry-hollow-terrain
description: Author or refine Strawberry Hollow rocks, roots, cliffs and tileable terrain surface bakes in Blender for the game's Terrain3D workflow.
---

# Strawberry Hollow terrain

## Blender

Open the [moss boulder variants](../../../resources/environment/woodland/moss_variants/MossBoulder-Variations.blend) and note the selected collection, contact origin, dimensions, silhouette and UV scale. For a refinement, capture the same side and ground-level view before and after. Compare the shape where Chibi stands or climbs and keep fine moss relief separate from collision geometry.

For surface bakes, inspect a repeated tile in light and shade against the [creek bend and swatches](../../../docs/art-direction.md). Preserve albedo/height and normal/roughness packing. Record normal orientation so a DirectX green channel is converted once for OpenGL. Reopen the export and check the maps against the source.

For Act I, use the [reference lookup](../../../docs/act-i-handoff.md) for the root, ribbon and sigil. Preserve their shared survey anchors across scales.

## Game handoff

Run the relevant boulder or mound exporter under the game’s `tools/woodland/` into scratch. Check the exporter build and source paths first. Import only the intended runtime files into a separate scratch project. Use Designer Mode for trusted placeables or instance the shared scene directly. Verify placement and a physics ray hit. Terrain3D owns level sculpting, region data and paint. Inspect the surface across a region boundary on Forward Mobile, including the walkable line in shade. For meadow changes check blocker movement, undo/redo, and save/reopen. Record renderer, viewport, instance density and measured cost for the reviewed patch.
