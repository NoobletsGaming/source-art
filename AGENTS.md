# Working on Strawberry Hollow source art

Strawberry Hollow is the game. Chibi is its playable character. Keep established filenames, tool names and asset IDs when writing about either.

## Where work belongs

| Location | Contents |
| --- | --- |
| [environment](environment) | Reusable scenery grouped by kit, then family, such as Woodland → Valley Flora. Props have their own families. |
| [characters](characters), [gear](gear), [items](items) | Characters and wardrobe, fitted equipment, and pickups. Keep a master with its inputs. The [lineup](characters/jade_shaun/lineup/Lineup.blend) assembles the linked Chibi, Jade and Shaun masters for comparison. Edit each character in its own master. |
| [concepts](concepts), [audio](audio) | Visual development by subject and source sounds by use. |
| [docs](docs), [archive](archive) | Maintained guidance and the illustrations it cites, and historical records respectively. Store temporary renders and before/after shots outside the checkout. |
| [.agents/skills](.agents/skills) | One directory per repeatable authoring workflow. Its SKILL.md names the task and explains the Blender checks and game handoff. Link new skills from the relevant workflow below. |
| [browser](browser), [public](public) | Three.js library code and site artwork, including the strawberry brandmark. Asset folders determine the navigation. |

## Create a model

1. Choose the closest family and open its master alongside a gameplay reference from the [art-direction guide](docs/art-direction.md). Record the reference model’s dimensions, contact point, material slots and viewing distance. Use the family’s naming convention.
2. Pick the workflow for the subject: [flowers and foliage](.agents/skills/strawberry-hollow-flowers/SKILL.md), [creatures and rigs](.agents/skills/strawberry-hollow-creatures/SKILL.md), or [terrain and surface bakes](.agents/skills/strawberry-hollow-terrain/SKILL.md).
3. Keep the new editable source, export input and private textures in the owning family. Reuse shared textures by relative path. When a family uses asset records, add the new model’s stable ID, display name and format paths beside it. Reopen the master from disk and inspect a disposable export.

## Refine an existing model

Start from its asset record or the actual exporter input. Confirm the named object exists in the proposed master. Capture the current model with a fixed camera, light, pose and scale outside the repo. Use the same [plant](.agents/skills/strawberry-hollow-flowers/SKILL.md), [creature](.agents/skills/strawberry-hollow-creatures/SKILL.md) or [terrain](.agents/skills/strawberry-hollow-terrain/SKILL.md) checks as for a new model. Preserve its ID, dependencies, rig and material slot names wherever the change permits. Compare matched close and gameplay-size views and record the intended difference.

## Hand off to the game

Keep the integration exporters, Godot post-import scripts, runtime models, Scene Builder entries and level placements in the sibling game checkout. Run its exporter into a disposable directory first. Test the approved result in a game copy, preserving existing resource paths and UID sidecars. Record the art commit, game revision, command and checks together. For a runner or wardrobe replacement that changes face geometry, regenerate the expression bake and check transitions before replacing shipped files.
