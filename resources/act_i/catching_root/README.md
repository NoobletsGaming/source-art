# Act I catching root and ribbon

The editable master is `catching_root.blend`. `build.py` creates its bark, moss and plants, and calls `ribbon.py` to construct the cloth. Both scripts use only Blender's Python API. The runtime export is `assets/environment/act_i/catching_root.glb` in the sibling strawberry-hollow checkout.

## Rebuild

Run Blender 5.2.5 in the background from any directory. The default output assumes source-art and strawberry-hollow are sibling checkouts. Use `--output` to choose another GLB location and `--blend` to choose another master location.

```sh
blender --background --python-exit-code 1 --python resources/act_i/catching_root/build.py -- \
  --output ../strawberry-hollow/assets/environment/act_i/catching_root.glb
```

The script replaces the named master and export. Run from the source-art root for the relative paths shown. The console reports the triangle count and output size. Check the imported materials and the grip in the game before accepting a rebuild.

## Coordinates and motion

Blender uses metres with X east, Y north and Z up. The origin corresponds to landing coordinates (-120, 0, 40) cm. The fixed gameplay markers place the grip at local (0, 0, 0.18) m and the ribbon tip at (0, 0, 0.12) m. The visible cloth follows a clearance envelope around the actual mesh. Its moving edge can differ from the tip marker. The central bark section follows the cloth at x = -0.086 + 0.082 cos(a) + 0.04 sin(a) and z = 0.119 + 0.082 sin(a), across y ±0.07 m. The root continues into the bank on both sides.

Bark, moss and plants carry vertex colours. The ribbon has separate wrap, knot and tail meshes. Tail UV.x increases from 0 at the knot to 1 at the tip for runtime flutter. The knot and wrap stay fixed. Export uses glTF Y-up, embedded materials and no external images. The checked build contains 16 meshes, 68,326 triangles and 6 materials.

Revision B gives the daisies cupped petals, raised pollen and buds. The folded clover and fern leaflets have thickness. The ribbon generator casts rays from the bark exterior toward its centreline to fit both turns. Check the underside and the long tail from the side after changing bark or cloth. For the exported mesh, check the static wrap and knot against the bark, then sample both tails over a full flutter cycle with the same UV mask, displacement and normals used in ribbon_flutter.gdshader.

Review the hand grip, sole contact, ribbon position and low reverse view in the playable Act I sequence. Gameplay collision and animation remain owned by the game scene.
