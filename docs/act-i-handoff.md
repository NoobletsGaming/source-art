# Act I reference lookup

Use approved art-bible revision `8ccecc1` as the starting point. Check the
current issue and later approved revisions before dispatch. Paths below are
relative to the art-bible checkout. The catalogue
`act-1/volume-4/reconciliation.json` holds stable IDs, source paths, consuming
scenes and separate production, concept and isolation statuses. Read
`act-1/volume-4/continuity.md` for the appearance ruling and
`act-1/volume-5/desk.md` for ownership and return evidence.

Check the existing pair under artwork/production/ID first. A ready pair
supplies a reference and prompt. Covered points to an existing study or
parent. Needed requires a confirmed gap. Check the game and source masters
before proposing a model. Map the art ID to the actual source record, runtime
resource and Designer ID where applicable. Keep all originals. Include
consuming scenes, dimensions, contact, material slots, state changes and
matched views in the return. A reference does not establish a working rig.
Revision specific paths in the approved catalogue and continuity ruling take
precedence over older files in the asset's root folder.

## House prop

For home.brochure, scenes 04–15, use
`artwork/production/home.brochure/prompt.md` and its D2 render.
Production is missing and the visual reference is ready. Check the existing
library first. The landscape A4 sheet folds into three 99 × 210 mm panels.
Preserve the house and four o'clock ink across lunch, door pickup and the
miniature reading view. Test both pickup paths and hand grip. Use one master.

## Scale changing landmark

For world.root and world.ribbon, scenes 11–15, and world.sigil, scenes
11–12, read `act-1/volume-3/trail.md` and `act-1/volume-3/small.md`.
Check the root candidate before revision. The ribbon and sigil have ready
references. In survey metres the grip at (215.8, 79) has height −1.42.
The ribbon tip is −1.48. At the landing (217, 79, −2), those become
(−120, 0, 58) and (−120, 0, 52) in local east, north, height centimetres.
The sigil is at (−60, 0, 20) in that frame. Verify the shared bark mark,
hand grip, release and sole contact. Treat camera marks as trials.

## Character

For cast.pip, scenes 14–15, use `artwork/production/cast.pip/prompt.md`.
Production needs revision and the reference is ready. Neutral standing height
is 4 cm beside 5 cm Chibi. Measure soles to crown on a shared plane, excluding
hair ornaments and wings. The legacy 0.01 wrapper converts centimetre
coordinates once. Measure the raw landmark length and apply the remaining
fit factor after conversion. Keep the actor in metres, verify forward axis,
and compare animated contacts and seated eyelines. The seats are 12 cm
apart. Pip moves to the 7 cm web before returning to her seat. Use spider B's
short rounded paws for the single bead correction. C remains a future
appearance option. Test the paw and web in motion.

The [Character Practice directory](../resources/characters/chibi/character-practice/)
includes the Revision 21 master and animation rig as Git LFS files. Retrieve
the LFS contents before opening them, and use the directory's README for
provenance and the production handoff.

## Assignment and return

For new reference exceptions use one dedicated chat per asset, with no
generation subagents. Check the catalogue again, supply the exact ID and
revision, and return render.png and prompt.md together for review. Group
compatible studies when authorised and retain the original sheet and crop
bounds. Record the actual prompt and sources. Modelling and integration
require their own approved issues.

Use a separate scratch project for the intended runtime export. Record the
Blender and Godot builds, source units, forward axis, material dependencies,
rig, clips and checks. The woodland exporter documents Blender 5.3. The
5.2.5 LTS scratch run produced 52 model keys and 57 texture keys versus 44
in the library, with two strawberry vertex tint differences. Reconcile the
toolchain and source revisions before replacing the library. Use the game's
protected launch and test workflows. Return evidence and unresolved checks
to the owning issue.
