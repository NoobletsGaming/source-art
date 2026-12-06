# Shaun wardrobe parts

This folder contains separate runtime-aligned assets for Shaun’s face, hair,
top, bottoms, and shoes. Each item has a GLB for inspection and a Blender
file that keeps its meshes, materials, shape keys, weights, and the shared
35-bone `Armature`.

## Source and runtime alignment

The five items were separated from the shipped wardrobe GLB at
[`../public/wardrobe-demo/models/shaun.glb`](../public/wardrobe-demo/models/shaun.glb),
SHA-256 `a3179c9384b23ad944277369fbe5ce326499fa6e7ddace549fe0ae44c4a16fdd`.
That file is byte-identical to `assets/characters/wardrobe/shaun.glb` in the
game checkout.
The standalone Blender files are editable subsets imported from that GLB,
not fresh authoring masters. The original
[`Shaun.blend`](../resources/characters/shaun/Shaun.blend) and
[`Shaun fit.blend`](../resources/characters/wardrobe/Shaun%20fit.blend) remain unchanged and are linked as
source downloads from each asset record.

A fresh run of the current game exporter, using
the game checkout's `source_art/ChibiRunner.blend` and
`source_art/wardrobe/export_presets.py --shaun`, produced a different
scratch GLB: SHA-256 `228b3bc9bbf3275ae299fdee6a632deb8fbb373493baa6e311bb3b06cad6736f`.
The raw Shaun master and fitted proof are byte-identical between the game and
source-art checkouts; the current `ChibiRunner.blend` input/export does not
reproduce the shipped wardrobe bundle. These assets follow the shipped bundle
so their rig and mesh bind data stay aligned with the current runtime. Reconcile
the exporter inputs before replacing that runtime bundle.

The Blender round-trip preserved all joint names and parents. Maximum rest
matrix difference was about `1.21e-6`; inverse-bind matrix difference was
about `2.85e-6`. Material slots and shape-key names match the bundle. Bounds
match within `3e-7 m`. A few curve-like details gain vertices during the
Blender 5.3 import/export round-trip: 2 face meshes, 1 hair mesh, 4 top meshes,
0 bottoms meshes, and 12 shoe meshes. The output GLBs omit the bundle’s
`Icosphere` bone-control helper, which is not wardrobe geometry.

## Sampled skin check

The top GLB was compared with the shipped bundle after applying the same
`Anim_Chibi_Sprint` frame 6 and `Anim_Chibi_LedgeHang` frame 45 actions from
the game’s current `ChibiRunner.blend`. For the 7,234-vertex camp shirt mesh,
maximum per-vertex position difference was `5.34e-7 m`, RMS difference was
at most `3.28e-7 m`, and bounds differed by at most `4.77e-7 m`. The shipped
wardrobe GLB contains no animation clips; this checks skinning round-trip
against identical sampled action data, not a Godot scene handoff.
