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
| [characters](resources/characters), [gear](resources/gear), [items](resources/items) | Characters and wardrobe, fitted equipment, and pickups. Keep each active master with its inputs. Before changing Chibi, read the [Chibi source status](resources/characters/chibi/README.md): `ChibiRunner.blend` and `SKM_ChibiRunner.fbx` are legacy inputs only; use the Character Practice master and animation rig for all new work. Retain Jade and Shaun's masters for their reusable wardrobe pieces. |
| [concepts](resources/concepts), [audio](resources/audio) | Visual development by subject and source sounds by use. |
| [docs](docs) | Maintained guidance and the illustrations it cites. Store temporary renders and before/after shots outside the checkout. |
| [.agents/skills](.agents/skills) | One directory per repeatable authoring workflow. Its SKILL.md names the task and explains the Blender checks and game handoff. Link new skills from the relevant workflow below. |
| [src](src), [public](public) | Three.js library code and site artwork, including the strawberry brandmark. Asset folders determine the navigation. |

## Asset browser

- Keep `src/js/main.js` as the Vite entry point. Mount one React root for the browser and import [the Sass entry point](src/scss/style.scss) there once. Let the shell own route and view state. Let route components own headings, controls, and content. Use strict TypeScript for browser domain logic and React components.
- Keep file discovery and metadata validation in the [inventory plugin](src/js/inventory.mjs). Keep indexing, route resolution, visibility, and format classification in pure modules. Derive grid and list from the same filtered items and shared presentation rules. Keep `resources/` as the source of inventory, metadata, and original downloads. Preserve asset paths in URL hashes, inspector query state, wardrobe aliases, and the GitHub Pages base at `/source-art/`.
- Keep Three.js engines under `src/js/threejs/` and their React mounts with the viewer components. Scope renderer instances, lazy imports, listeners, and pending loads to the active route. Pass the abort signal through to loaders and release resources on cleanup, including results that arrive late.
- Follow SMACSS to organize base rules, layout, and components. Use BEM names for component blocks, elements, and modifiers. Use semantic state selectors such as `[aria-current="location"]` where the markup already exposes the state.
- Reuse Sass tokens for shared design values. Keep static styles in Sass and measured geometry with the code that calculates it. Preserve existing values during structural refactors and discuss intentional visual changes before making them.
- Keep production component styles in `src/scss/components/` and load them in order through [the Sass index](src/scss/components/_index.scss). Keep shared folder control styles in [their own Sass partial](src/scss/_folder-controls.scss).
- Add or update an isolated example in the standalone [styleguide](styleguide.html) for every new or changed shared UI variant. Use production components and styles with local fixtures. Keep the integrated demo for testing navigation, search, and filtering together.
- Use native controls, visible keyboard focus, and accessible names. Use the [shared icon module](src/js/icons.js) for Lucide icons. Let them inherit `currentColor`, size them in Sass, and hide decorative icons from assistive technology. Keep the Strawberry Hollow brandmark and asset artwork in their own files.
- Run `npm run lint`, `npm test`, and `npm run build` before a browser checkpoint. The build includes strict TypeScript and all three checks run in the Pages workflow. Add regression tests when changing metadata, routing, layout selection, or cleanup behavior. Use `npm run dev` for local checks and `npm run preview` to inspect the bundle.
- For appearance-preserving changes, compare affected views at fixed desktop and mobile sizes, including adjacent widths when a breakpoint is involved. Check computed styles when selectors or shared values move. Verify affected interactions with the keyboard, and check behavior changes separately from stylesheet cleanup.

## Create a model

1. Choose the closest family and open its master alongside a gameplay reference from the [art-direction guide](docs/art-direction.md). Record the reference model’s dimensions, contact point, material slots and viewing distance. Use the family’s naming convention.
2. Pick the workflow for the subject: [flowers and foliage](.agents/skills/strawberry-hollow-flowers/SKILL.md), [creatures and rigs](.agents/skills/strawberry-hollow-creatures/SKILL.md), or [terrain and surface bakes](.agents/skills/strawberry-hollow-terrain/SKILL.md).
3. Keep the new editable source, export input and private textures in the owning family. Reuse shared textures by relative path. When a family uses asset records, add the new model’s stable ID, display name and format paths beside it. Reopen the master from disk and inspect a disposable export.

## Refine an existing model

Start from its asset record or the actual exporter input. Confirm the named object exists in the proposed master. Capture the current model with a fixed camera, light, pose and scale outside the repo. Use the same [plant](.agents/skills/strawberry-hollow-flowers/SKILL.md), [creature](.agents/skills/strawberry-hollow-creatures/SKILL.md) or [terrain](.agents/skills/strawberry-hollow-terrain/SKILL.md) checks as for a new model. Preserve its ID, dependencies, rig and material slot names wherever the change permits. Compare matched close and gameplay-size views and record the intended difference.

## Hand off to the game

Keep the integration exporters, Godot post-import scripts, runtime models, Designer Mode catalog entries and level placements in the sibling game checkout. Run its exporter into a disposable directory first. Test the approved result in a game copy, preserving existing resource paths and UID sidecars. Record the art commit, game revision, command and checks together. For a runner or wardrobe replacement that changes face geometry, regenerate the expression bake and check transitions before replacing shipped files.

For Chibi, treat the archived source files listed in the [character guide](resources/characters/chibi/README.md) as legacy inputs. The legacy `tools/export_parkour_assets.py` exporter can overwrite the live model in older game revisions. Always select a disposable output root.

## Act I production handoffs

Read the [approved reference lookup](docs/act-i-handoff.md) before assigning
work for the opening. Resolve the catalogue ID and current approved revision
before opening a master. Keep visual approval, production status and placement
verification separate. The game owns reusable runtime scenes and placements.
Use one dedicated chat per new art exception, without generation subagents.
Preserve original studies and editable masters. Return the prompt, reference,
source provenance and checks to the owning issue. Follow the game repository's
current instructions for implementation and protected verification.
