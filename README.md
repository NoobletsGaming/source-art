# Strawberry Hollow source art

This repository holds the editable art for Strawberry Hollow. Clone it beside the game checkout. Git LFS is required to download the models and other large files.

```sh
git lfs install
git clone https://github.com/NoobletsGaming/source-art.git
cd source-art
npm ci
npm run dev
```

Open the local address printed by Vite. Node.js 20.19 or later, or 22.12 or later, is required. The folder tree follows the source directories. Select a GLB, glTF, FBX, or OBJ to inspect it in Three.js. Open Blender masters in Blender.

The Woodland preview uses a snapshot of the game exporter material manifest in `browser/woodland-materials.json`. Refresh it from a new Woodland export when material recipes change. Three.js approximates the game shaders.

The source files came from game revision `a7a6e27`. The game repository retains integration exporters and shipped runtime assets. See AGENTS.md for the art and game handoff workflow.
