![First light at the creek, from the game's menu concept artwork](docs/images/creek-light.jpg)

# Strawberry Hollow

**[Open the asset browser ↗](https://noobletsgaming.github.io/source-art/)** · [Component styleguide](https://noobletsgaming.github.io/source-art/styleguide.html) · [Artist and agent guide](AGENTS.md) · [Art direction](docs/art-direction.md)

Explore the woodland at Chibi’s height. This library holds the editable models, textures, sounds and visual references that give Strawberry Hollow its scale.

Source assets live in [`resources/`](resources). Pass that directory as the source root to game exporters.

For current Chibi model and motion source guidance, see the [Chibi character guide](resources/characters/chibi/README.md).

| Woodland | Pip | First Steps |
| --- | --- | --- |
| [![Folded bellflower petals](docs/images/bellflower_folds_detail.jpg)](resources/environment/woodland) | [![Pip’s fairy silhouette](docs/images/pip.jpg)](resources/characters/pip) | [![The trail at the creek bend](docs/images/first-steps-bend.jpg)](docs/art-direction.md) |
| [Explore the plant families](resources/environment/woodland) | [Inspect the rig and clips](resources/characters/pip) | [Read the valley references](docs/art-direction.md) |

## On your Mac

With Git LFS and Node.js 26.14.0 installed, run these commands from the folder containing your game checkout.

```sh
git lfs install
git clone https://github.com/NoobletsGaming/source-art.git
cd source-art
npm ci
npm run dev
```

Open the address Vite prints. Select a GLB or FBX to orbit the model, or open its editable master in Blender. To make a new model or refine one, start with the [authoring guide](AGENTS.md).

Pushes to main rebuild the public browser. Its Woodland materials use a snapshot of the game exporter's manifest. Refresh `src/js/threejs/woodland-materials.json` when those recipes change. The original art snapshot came from game revision `a7a6e27`.

Folder labels and cover artwork can be configured with [asset browser metadata](docs/asset-browser-metadata.md).
For browser code, start with the [asset browser architecture guide](docs/asset-browser-architecture.md).

## Developer checks

Run `npm run lint` for JavaScript and Sass linting, `npm test` to type-check the TypeScript unit fixtures and run both TypeScript and JavaScript unit tests, and `npm run build` to type-check and create the production bundle. After a build, use `npm run preview` to inspect that bundle locally.

### Browser regression checks

The opt-in Playwright suite exercises keyboard navigation, focus restoration, and fixture filtering in headless Chromium. It uses Playwright's [`webServer` configuration](https://playwright.dev/docs/test-webserver) with server reuse disabled, starts Vite on the dedicated loopback port `4178`, and fails if another server already owns that port.

Install Playwright's Chromium build once, then run the browser checks:

```sh
npx playwright install chromium
npm run test:browser
```

### Pages artifact smoke check

Run `GITHUB_ACTIONS=true npm run build` followed by `npm run test:pages` to preview the built `/source-art/` artifact on port `4179`. The smoke check opens an encoded concept-image route and confirms its original PNG loads with valid image dimensions and signature.
