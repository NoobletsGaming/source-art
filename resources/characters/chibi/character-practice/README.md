# Chibi in Character Practice

Use **ChibiRunner-Revision21.blend** for geometry, materials and rig edits.
This is the original fitted master from Strawberry Hollow #212. It includes
the iris gradient and the runtime hand simplification. The older master one
directory up is still used by legacy fitting tools and has different bones.

Use **ChibiRunner-AnimationRig.blend** to inspect and author motion against
the 64-bone game skeleton. It was imported from **chibi_runner.glb** with
36 actions and four packed images. Blender adds a bone display helper.
Keep new actions separate from the original clips until gameplay approval.

The GLB in this folder is an exact reference copy of the game asset in
`assets/characters/chibi_runner.glb` at c1f096d. The live path is Character
Practice → Playground → Player → Chibi → VisualPivot → ChibiModel.
The game import hook enables vertex colors for the skin and hair.

## Reproduce the approved export

Run from this folder with Blender 5.2.5 LTS, Python 3 and GAME pointing to
the Strawberry Hollow Git checkout. The original animation data comes
from the pre-fit runner at 36674eb. The merger maps channels by bone name
and verifies the copied sampler bytes. All outputs go to a temporary folder.

```sh
out="$(mktemp -d)"
/Applications/Blender.app/Contents/MacOS/Blender -b ChibiRunner-Revision21.blend \
  --python-exit-code 1 --python Export/reexport_saved_master.py -- "$out/static.glb"
git -C "$GAME" show 36674eb:assets/characters/chibi_runner.glb > "$out/baseline.glb"
python3 Export/merge_animations.py "$out/baseline.glb" "$out/static.glb" "$out/rebuilt.glb"
python3 Export/compare_glbs.py chibi_runner.glb "$out/rebuilt.glb"
cmp chibi_runner.glb "$out/rebuilt.glb"
```

For the unedited master the rebuilt file matches byte for byte. SHA-256
`1e0db4abd0ccec2c7e9d5b1688adb1c99e608bd2cf66b964b4dd84272dbaee05`.

[Practice movement studies](motion/README.md) contains the separate editable action set for #127.
