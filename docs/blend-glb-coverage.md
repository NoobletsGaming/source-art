# Blend and GLB coverage plan

Inventory from source-art `9e414cb` and the local `chibis-playground`
checkout at `6fa18cd`, 2026-12-06. Scope is tracked .blend and .glb files.
Game paths below are relative to the game checkout. This audit establishes
provenance from asset records, manifests, exporter inputs, and game history.
Opening the masters in Blender and reproducing the exports are implementation
checks.

## Source-art GLBs and their Blender masters

At the inventory revision, source-art had **37 Blend files and 9 GLBs**. The
nine GLBs map through their asset records and FBX inputs to the sources below.
The other **35 Blend files** have a disposition in the next sections. The nine existing
browser GLBs differ byte-for-byte from the corresponding game GLBs. Use them
as the reference for browser packaging and review each game export before
publishing a browser copy.
[Asset record and manifest guide](asset-browser-metadata.md) ·
[Woodland material snapshot](../src/js/threejs/woodland-materials.json)

| Blender master | Existing browser GLBs | Plan |
| --- | --- | --- |
| [CloverBank.blend](../resources/environment/woodland/clover_bank/CloverBank.blend) | `bank_arch_tuft.glb`, `bank_clover.glb`, `bank_satin_grass.glb` | Add the shared master to each existing asset record’s `contents.sources` so the browser shows the source alongside its model. |
| [ValleyFlora.blend](../resources/environment/woodland/valley_flora/ValleyFlora.blend) | `valley_bellflowers.glb`, `valley_leaf_shrub.glb`, `valley_strawberry.glb` | Link the three meshes present in this master. |
| [ValleyFlora_FBXRecovery.blend](../resources/environment/woodland/valley_flora/ValleyFlora_FBXRecovery.blend) | `crossing_arching_bellflowers.glb`, `crossing_dimpled_strawberry.glb`, `mixed_bellflower_cluster.glb` | Blender inspection found these three meshes absent from the original family master. The recovery master contains their exact FBX geometry, UVs, normals, material slots and recorded provenance. |

## Blender masters with reusable game GLBs

The woodland game manifest contains 52 Blender-backed models. Nine already have
browser counterparts. These 12 masters account for the other 43. Use the
existing FBX-to-GLB export recipe and validate current game GLBs for browser
reuse first. Export each named asset separately from its family input. Keep
the browser GLB beside the owning asset or asset record and preserve the
existing FBX link. The game exporter at the audited revision still expects
the legacy source tree. For scratch runs, stage the specific FBX inputs and
textures in that layout using `export-layout.json`, or add support for the
current layout in the game exporter. Validate the input mapping before running
it. [Woodland source layout](../resources/environment/woodland/export-layout.json)

In the following table, model names are GLB basenames and the game GLBs live
under `assets/environment/woodland/<family>/`.

| Blender master | Game family and GLB basenames | What to check |
| --- | --- | --- |
| `Valley_Understory.blend` | `valley_understory/` · `birch_trail_plush_moss`, `crossing_rounded_blossoms`, `moss_pillow`, `painted_clover`, `painted_mixed_blooms`, `painted_pebbles`, `painted_shrub`, `painted_violets`, `painted_woodland_blooms`, `violet_tussock`, `woodland_blossoms` | Plant contact, vertex tint, two-sided foliage and the distinction between moss pillow and plush moss. |
| `ValleyCliffs.blend` | `valley_cliffs/` · `creek_boulder_low_wedge`, `creek_boulder_offset_bluff`, `creek_boulder_stepped_flank`, `creeping_moss_boulder`, `moss_cliff_shelf`, `moss_creek_boulder`, `moss_promontory` | Bark or stone and moss slots, baked normals, scale, and stable contact. |
| `Valley_LotusStep.blend` | `valley_lotus/lotus_step` | Keep the pad’s pivot, top surface and underside. |
| `Valley_LotusBloom.blend` | `valley_lotus/lotus_bloom` | Use the explicit Bloom master override and check translucent or two-sided petals. |
| `Valley_AmberStep.blend` | `valley_mushrooms/amber_step` | Preserve cap and stem materials and the placement origin. |
| `ValleyRoot.blend` | `valley_root/` · `moss_root_arch`, `root_walk_shell` | Keep both parts and their shared texture set. Check the bark and moss bake, the opening, and how the walk shell meets the arch. |
| `ForestKit.blend` | `forest/` · `birch_branch`, `dew_drop`, `flower_cluster`, `mushroom_cap_large`, `mushroom_cap_step`, `river_pebble`, `root_arch`, `twisted_root_wall` | Export each direct master input. Confirm the separately authored bridge and strawberry overrides below. |
| `AutumnLeafBridge.blend` | `forest/autumn_leaf_bridge` | Use the dedicated bridge source and check its contact points and foliage materials. |
| `ForestFoliage_V3.blend` | `forest/` · `clover_patch`, `moss_tuft`, `wildflower_sprout` | Preserve leaf alpha, normals and vertex colors used by the material recipes. |
| `ForestKit_V2.blend` | `forest/` · `bellflower_arch`, `floating_petals`, `moss_terrain`, `mushroom_bounce_v2`, `mushroom_step_v2`, `root_arch_v2` | Use the existing Bellflower Arch record as the pilot. Verify revision-specific meshes and distinguish `moss_terrain` from the separate Unreal-origin solid mesh. |
| `ForestStrawberryPlant.blend` | `forest/strawberry_plant` | Use the separate V1 source and preserve leaf and fruit materials. |
| `ForestStrawberryPlantV2.blend` | `forest/strawberry_plant_v2` | Use the separate V2 source and check the revised silhouette against V2 references. |

Seven additional forest FBXs are explicitly excluded from the current game
export. The proposed browser plan is to give each a preview where it can be
verified against its master. For `ForestKit.blend`, confirm
`SM_Forest_AcornCottage`, `SM_Forest_PetalLantern`, `SM_Forest_RootAlcove`,
`SM_Forest_TwigBridge`, and `SM_Forest_TwigFence` against the existing FBX
inputs. Check emissive lantern material, contact and scale on the props, and
the distinction between the Forest Cottage and Valley Cottage. For
`ForestKit_V2.blend`, verify `SM_Forest_AcornCottage_V2` as its own revision.
For `SM_Forest_SkyDome`, check whether an inside-facing preview works in the
orbit viewer and use a representative image if it needs an interior viewpoint.

| Blender master | Game GLB or source relationship | What to do |
| --- | --- | --- |
| `MossBoulder-Variations.blend` | `boulder_variants/creek_skimmer.glb`, `boulder_variants/olive_cushion.glb`, `boulder_variants/bank_boulder.glb` under game woodland | Use `export_boulder_variants.py` in a disposable game copy if regeneration is needed. Verify each stone and moss bake, shoots, origin, and silhouette at gameplay size. |
| `MossMound-Variations.blend` | `mound_variants/trail_cushion.glb`, `mound_variants/olive_cushion.glb`, `mound_variants/creek_bank_mat.glb` under game woodland | Use `export_mound_variants.py`; check normal and color bakes and ground contact. Treat the boulder and mound Olive Cushions as separate assets. |
| `MossBoulder-OliveCushion.blend` | Standalone precursor carried into `MossBoulder-Variations.blend` | Link as a related source to the boulder Olive Cushion after confirming its geometry and materials match the specific variant. |
| `MossMound-OliveCushion.blend` | Standalone precursor carried into `MossMound-Variations.blend` | Link as a related source to the mound Olive Cushion after checking the variant’s origin and material revision. |
| `ChibiRunner.blend` | `assets/characters/chibi_runner.glb`, `assets/characters/wardrobe/chibi.glb`; also a rig input for fitted presets | Use `export_parkour_assets.py` for the runner and `wardrobe/export_presets.py` for the preset. Stage the expected animation FBXs and check clips, skin weights, mouth shapes and expression transitions. |
| `Jade.blend` | `assets/characters/wardrobe/jade.glb` | Use the wardrobe preset export with Chibi’s rig. Check Jade’s option textures, seams, hair and expressions during playback. |
| `Shaun.blend` | `assets/characters/wardrobe/shaun.glb` | Use the wardrobe preset export with Chibi’s rig. Check Shaun’s curls, fitted joints and expressions. |
| `PipFairy.blend` | `features/fairies/pip.glb` | Run `tools/export_pip.py` with a scratch `--output` if needed. Check wing motion, clip names, rig and scale. |
| `Chibi_Dive_Mask_Swimming.blend` | `assets/characters/chibi_dive_gear.glb` | Use `tools/export_chibi_dive_gear.py` in a disposable copy. Verify forehead goggles, fitted mask and detachable snorkel as separate gear meshes. |
| `Chibi Scarf Parachute.blend` | `assets/characters/chibi_scarf_canopy.glb` | Use `tools/export_chibi_scarf.py` in a disposable copy. Check canopy materials, attachment points and the grip pose. Publish a standalone geometry preview. |
| `StrawberryPickup.blend` | `features/items/strawberry/art/strawberry_pickup_model.glb` | Reuse after checking fruit, cap, seeds, origin and size. If regenerated, select the pickup geometry and preserve the authored material split. |
| `FirstSteps-BalanceLog.blend` | `levels/first_steps/art/balance_log/fallen_birch.glb` | Validate against the Dry Crossing model. Use `build_birch_log.py -- --output-dir <scratch>` through Blender if regenerating. Keep this pairing distinct from the Valley Bridges birch log. |

## Blender files needing a preview export or a review decision

| Blender file | What to do |
| --- | --- |
| `RooftopClimbing.blend` | Export separate previews from `SM_RooftopHolds.fbx` and `SM_RooftopNet.fbx`. Confirm meshes against `build_stations.py` and check mounting faces, origin and net material. |
| `ValleyBridges.blend` | Export separate previews for `SM_ValleyBirchBalanceLog`, `SM_ValleyRopeSeatSwing`, `SM_ValleyZipLandingFrame`, and `SM_ValleyZipLaunch` using their FBXs. Check rope ends, seat or landing surfaces, and placement pivots. |
| `ValleyAcornCottage.blend` | Export the model from `SM_ValleyAcornCottage.fbx` or the matching master mesh. Check bark, roof, transparency if used, doorway scale, and origin. |
| `StrawberryLamp.blend` | Export the lamp geometry with baked or simplified Blender materials. Preserve emissive veins and readable glass, then compare against the existing twilight and turnaround renders. |
| `Mixed fit.blend` | Reproduce the temporary `Mixed fit.glb` using game `source_art/wardrobe/build_fit.py` in a disposable copy if an interactive fitting preview is wanted. Otherwise use the existing poses and record it as a fitting proof. |
| `Shaun fit.blend` | Use the same builder’s `--shaun` option for a temporary `Shaun fit.glb` if wanted. Check the fitted joints and mouth animation before publishing. Otherwise use the existing Shaun review artwork. |
| `Lineup.blend` | Keep the linked comparison scene and verify that it opens against Chibi, Jade and Shaun at their relocated paths. Give the lineup an image preview and link each character’s own model. |
| `FirstStepsMossReview.blend` | Keep the original boulder and mound comparison with its review images. Link the approved variant previews. If this comparison needs orbiting, export only the explicitly selected review meshes. |
| `MossBoulder-RaisedMoss.blend` | Keep it as the earlier raised-moss review with its render. If the earlier revision needs a GLB, bake its material separately and compare it against the saved review image. |
| `Chibi_Dive_Mask.blend` | Treat the dry fitting as an earlier review and link the existing image alongside the swimming master. If an orbitable comparison is needed, export the dry mask geometry separately. |
| `Chibi Parachute.blend` | Keep the original concept and its image alongside the fitted scarf. If the concept needs a GLB, export just the canopy/prop geometry and confirm the intended pose against the concept render. |

## Game GLBs without a confirmed Blender master

The game checkout has **69 runtime GLBs** and **14 Unreal extraction GLBs**.
The runtime count is 52 Woodland manifest models with masters, six moss
variants, nine character/gear/item/level files with source relationships, and
two derivatives of Unreal meshes. Nine other Unreal extraction GLBs have
botanical counterparts in Clover Bank or Valley Flora; record those as Unreal
inputs or references according to their provenance. The five rows below cover
the other extractions and their runtime derivatives where present.

Search for the original DCC source and Unreal asset provenance before creating
a Blender master. If the original is unavailable and the asset needs editing,
import the exact Unreal GLB into a new recovery master. Record that it was
recovered from the export and identify any lost material graphs, modeling
history, or procedural controls. Keep the source extract available for a
matched re-export comparison.

| Unreal extraction GLB | Game derivative | What the recovery needs |
| --- | --- | --- |
| `SM_FirstSteps_RiverGravel.glb` | `unreal_extract/first_steps_river_gravel.glb` under game woodland | Recover the original or import the extracted mesh. Preserve its placement scale, UVs and `M_ValleyCreekGravel` slot. Check fit at the creek. |
| `SM_Forest_MossTerrain_Solid.glb` | `unreal_extract/moss_terrain_solid.glb` under game woodland | Check the Forest V2 source for the exact solid mesh before opening a recovery master. Preserve `MI_Forest_MossBank` and compare terrain bounds and surface profile. |
| `SM_Forest_CanopyBough_A.glb` | Extract only | Check the kit masters for the exact named part. Recover the original or import Bough A with its local pivot and bark/leaf material slots. Check its placement against Unreal metadata. |
| `SM_Forest_CanopyBough_B.glb` | Extract only | Check the kit masters for the exact named part. Recover Bough B separately and retain its own orientation and dimensions. |
| `SM_Forest_CanopyCrown.glb` | Extract only | Check the kit masters for the exact named part. Preserve the crown pivot and bark/leaf slots and compare the assembled silhouette with both boughs. |

## Implementation order and acceptance

1. **Agree on coverage.** Approve the review-file and Unreal-recovery
   dispositions above. Record one row per preview with its master, exact Blender
   object or collection, input FBX or extraction, destination, and any texture
   or rig dependencies. Verify all linked paths from the relocated repository.
2. **Pilot the browser handoff.** Use Bank Clover to verify source discovery on
   an existing GLB and Bellflower Arch to verify publishing a game-backed GLB
   beside an existing FBX. Inspect both through the normal browser routes. Check
   materials without Godot post-import scripts, orbit scale, texture loading,
   and the current FBX, GLB and Blender download paths.
3. **Finish the matched sets, then export the gaps.** Proceed family by family
   with scratch GLB and FBX exports. Store the FBX alongside the paired preview
   and source. Compare any replacement of an existing FBX against its current
   export before updating the file at its existing path. Compare fixed close and
   gameplay-size views, node and
   material names, dimensions, origins and animation lists where applicable.
   Check the two Olive Cushions as separate assets and validate their baked
   texture cost. Reopen each changed master from disk.
4. **Review recovered sources and close the inventory.** Compare any recovered
   master's GLB to the exact extraction. Check existing Godot placement,
   collision, skins and animations in a disposable game copy where applicable.
   Preserve paths and UID sidecars for game assets. Record the source commit,
   game revision, command and checks. Every file should end with a verified
   pairing, an agreed review disposition, or a documented source recovery.
