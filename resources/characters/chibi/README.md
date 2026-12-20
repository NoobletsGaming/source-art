# Chibi source status

## Archived · original runner

`ChibiRunner.blend` and `SKM_ChibiRunner.fbx` are preserved here as legacy
inputs only. The copy at `inputs/SKM_ChibiRunner.fbx` is legacy as well. Do
not treat these files as the active editable master or as the basis for new
character work.

## Current · Character Practice

Use the sources in [Character Practice](character-practice/), tracked in
[Strawberry Hollow #127](https://github.com/NoobletsGaming/strawberry-hollow/issues/127).
If either file is missing, retrieve the Git LFS contents or current handoff
before editing.

- `character-practice/ChibiRunner-Revision21.blend` — model master.
- `character-practice/ChibiRunner-AnimationRig.blend` — motion source.

The historical GLB reference in Strawberry Hollow at `c1f096d` is
`assets/characters/chibi_runner.glb` (SHA-256
`1e0db4abd0ccec2c7e9d5b1688adb1c99e608bd2cf66b964b4dd84272dbaee05`). The
legacy `tools/export_parkour_assets.py` exporter in older game revisions can overwrite
that runtime path. Use a disposable output root for historical exports.
