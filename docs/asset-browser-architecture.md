# Asset browser architecture

The browser lets designers browse and download the files they maintain in `resources/`. Vite reads that tree when developing and building the site. Deployment copies original assets under `/source-art/resources/` with their existing names and hierarchy.

## Inventory and routes

The Vite inventory plugin discovers files and validates [collection metadata](asset-browser-metadata.md). Collection metadata supplies presentation details and structured asset records describe model, texture, and source relationships. The asset index applies precedence and naming fallbacks. Hidden collections are excluded from discovery, while their indexed paths still resolve.

The route resolver takes a hash and the index and selects the folder, gallery, file, or inspector view. Use the shared hash serializer for links and the shared asset URL helper for original files. Preserve encoded names, wardrobe aliases, structured asset defaults, and inspector query state. A material slot selection updates the current URL in place so the viewer keeps its canvas.

## UI and viewers

The React shell owns navigation and the grid/list preference. Each route renders its heading and content. Folder controls filter the same items for grid and list, while the listing model chooses the presentation based on view, collection, and file type.

Put shared markup in components and component styles in Sass. Use a local fixture to show each shared variant in the standalone styleguide. Its integrated demo exercises navigation, search, and filtering.

The React viewer adapters give Three.js a dedicated host element and an abort signal. Keep renderer and model disposal tied to that mount. An import or load that completes after navigation should release any resources it acquired.

## Local checks

- `npm run dev` starts the Vite browser and styleguide.
- `npm run lint`, `npm test`, and `npm run build` run the checks used by the Pages workflow.
- `GITHUB_ACTIONS=true npm run build` builds with the published `/source-art/` base. Run `GITHUB_ACTIONS=true npm run preview` to check that bundle before publishing.
