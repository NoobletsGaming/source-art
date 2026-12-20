# Practice movement studies

Practice.blend contains the 23 new in-place actions for Strawberry Hollow
#127, separate from the 36 original animations in the parent folder. Select
an action in Blender’s Action Editor. These are playtest candidates.

| Actions | Range at 80 fps |
| --- | --- |
| Walk in eight directions | 0–52 |
| Lateral jog, left and right | 0–40 |
| Run in seven directions | 0–32 |
| Left and right brake, push and plant | 0–16 |

For gait loops the left foot supports frame zero, the right foot supports
the midpoint, and the last frame repeats the first. The ball joint sits
about 4 cm above the sneaker sole. The game model uses +X for Chibi’s left
and +Z forward. Blender uses −Y forward.

## Export edits

Run in the game checkout with SRC set to an absolute **copy** of this
motion folder. The last command writes the practice animation resources
to the current checkout. Inspect the JSON before replacing any clips.

```sh
/Applications/Blender.app/Contents/MacOS/Blender -b "$SRC/Practice.blend" \
  --python-exit-code 1 --python "$SRC/export_actions.py"
cp "$SRC/edited.json" "$SRC/clips.json"
HOME="$(mktemp -d)" /Applications/Godot.app/Contents/MacOS/Godot \
  --headless --path . --script res://tools/launch.gd -- -- \
  --headless --script "$SRC/export.gd"
```

To rebuild the initial studies from parameters, run Blender with
`--background --factory-startup --python "$SRC/author.py"` from the game
checkout. This overwrites Practice.blend and clips.json in the copy.
