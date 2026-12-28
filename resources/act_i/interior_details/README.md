# Act I family home details

These editable Python masters generate the reusable interior props and their
printed artwork. The television and disconnected lead share an origin. The
remote, pen, keys, food, drinks, folio, phone and three brochure panels are
separate assets so the opening can move them independently.

## Rebuild

From the Strawberry Hollow game checkout, with the matching source-art
checkout beside it, run

```sh
python3 ../source-art/resources/act_i/interior_details/print_brochure.py
/Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup \
  --python-exit-code 1 \
  -P ../source-art/resources/act_i/interior_details/build_details.py
```

Blender 5.2.5 was used for the first export. The script writes GLBs to
`features/houses/family_house/details/` in the sibling game checkout. Set
`ACT_I_DETAILS_OUT` to an absolute output directory to build elsewhere.
The print script writes the two PNGs beside itself. Blender embeds those
images in each brochure GLB. No manual scene edits are needed to rebuild.

Set `ACT_I_DETAILS_ONLY=sandwich` to export only the sandwich. Multiple
asset names can be separated by commas. Combine this with
`ACT_I_DETAILS_OUT` to write a selective build to a temporary directory.

## Editing

- `build_details.py` defines dimensions, materials, bevels and the separate
  assets. The helpers accept Godot coordinates in metres and convert to
  Blender's Z-up frame. Each export joins geometry by material.
- `print_brochure.py` draws the wordless front map and reverse panels. The
  centre margin is blank for the animated house and four o'clock ink in the
  game. The third reverse panel carries the strawberry cover.
- The game owns placement and motion in `features/act_opening/lunch.gd` and
  `quiet_house.gd`. The house generator places the television. Preserve the
  panel origins, lead origin and hand contact points when changing geometry.

The references are the approved family-home production artwork and the
021 lunch study. Keep the printed map, tactile finishes and period objects
consistent with those references.
