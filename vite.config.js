import { defineConfig } from 'vite';
import { cp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { assetInventory } from './browser/inventory.mjs';

const roots = ['archive', 'audio', 'characters', 'concepts', 'environment', 'gear', 'items', 'reviews'];
export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/source-art/' : '/',
  plugins: [
    assetInventory(),
    {
      name: 'copy-source-assets',
      async closeBundle() {
        if (process.env.NODE_ENV !== 'production') return;
        for (const root of roots) await cp(resolve(root), resolve('dist', root), { recursive: true });
      },
    },
  ],
});
