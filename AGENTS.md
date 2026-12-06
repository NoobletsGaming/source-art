# Working on Strawberry Hollow source art

Strawberry Hollow is the game. Chibi is its playable character. Keep established filenames, tool names and asset IDs when writing about either.

## Commit messages

All commits must follow the Commitizen convention. Write the subject as `type(scope): Summary`, with an optional scope. Keep the type and scope lowercase, and capitalize the first word of the summary.

1. Separate the subject from the body with a blank line.
2. Limit the entire subject line, including the type and any scope, to 50 characters.
3. Start the summary with a capital letter.
4. Omit the trailing period from the subject line.
5. Use the imperative mood in the summary.
6. Wrap the body at 72 characters per line.
7. Use the body to explain what changed and why. Leave implementation details to the diff.

Keep each commit focused on a single feature or coherent change. If the summary needs “and” to tie together unrelated changes, split the work into separate commits.

Commit at checkpoints as each focused change is ready. The user decides when to push. Push only when the user explicitly asks.

```text
docs(repo): Clarify commit message rules

Record the subject and body requirements so contributors can apply them
consistently.
```

## Where work belongs

| Location | Contents |
| --- | --- |
| [environment](resources/environment) | Reusable scenery grouped by kit, then family, such as Woodland → Valley Flora. Props have their own families. |
| [characters](resources/characters), [gear](resources/gear), [items](resources/items) | Characters and wardrobe, fitted equipment, and pickups. Keep a master with its inputs. The [lineup](resources/characters/jade_shaun/lineup/Lineup.blend) assembles the linked Chibi, Jade and Shaun masters for comparison. Edit each character in its own master. |
| [concepts](resources/concepts), [audio](resources/audio) | Visual development by subject and source sounds by use. |
| [docs](docs) | Maintained guidance and the illustrations it cites. Store temporary renders and before/after shots outside the checkout. |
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
