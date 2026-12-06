import { defineConfig } from 'vite';
import { cp } from 'node:fs/promises';
import { resolve } from 'node:path';
import { assetInventory, isCollectionMetadata, isFinderMetadata } from './src/js/inventory.mjs';

export default defineConfig({
  base: process.env.GITHUB_ACTIONS ? '/source-art/' : '/',
  build: {
    rollupOptions: {
      input: [resolve('index.html'), resolve('wardrobe-demo.html'), resolve('styleguide.html')],
    },
  },
  plugins: [
    assetInventory(),
    {
      name: 'copy-source-assets',
      async closeBundle() {
        if (process.env.NODE_ENV !== 'production') return;
        await cp(resolve('resources'), resolve('dist', 'resources'), {
          recursive: true,
          filter: path => !isCollectionMetadata(path) && !isFinderMetadata(path),
        });
      },
    },
  ],
});
