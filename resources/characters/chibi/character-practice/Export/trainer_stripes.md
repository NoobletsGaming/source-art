# Adaptive trainer stripes

Issue #331 restores the two lavender side stripes on each cream trainer.
The editable source for this correction is the fitted inner stripe geometry
in the game's `assets/characters/chibi_personality.scn`. It was previously
named `Group Goggle strap | lavender`; it is not the head strap. There is
no matching independent Blender master for this packed Adaptive scene.

The game script `tools/character_baseline/restore_trainer_stripes.gd`
renames that mesh and fits two outer bands to each shoe upper. The outer
bands follow the upper surface in rest space, sit just above the welt and
use interpolated skin weights from the upper. Both meshes use the same
lavender surface material. Both names match the existing trainer dressing
visibility rules. The character rig and other meshes are left in place.

With Godot 4.8 and a checkout of strawberry-hollow, run from the game root:

```sh
"/Applications/Godot 4.8.app/Contents/MacOS/Godot" --headless --path . \
  --script res://tools/launch.gd -- -- --headless \
  --script res://tools/character_baseline/restore_trainer_stripes.gd
```

This writes the shared packed scene in place. Run on a clean checkout or
worktree and review the resulting scene before committing. The script
accepts the original or already renamed inner mesh and replaces the outer
mesh on repeat runs. The old `chibi_runner.glb` and Revision 21 Blender
master remain reference assets; neither is re-exported for this fix.
