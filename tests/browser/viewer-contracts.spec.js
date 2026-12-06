import { expect, test } from '@playwright/test';

const rootFolder = 'environment/woodland/root';
const firstModel = `${rootFolder}/SM_RootArch_A.glb`;
const secondModel = `${rootFolder}/SM_RootArch_B.glb`;

function hashFor(path, values) {
  const query = new URLSearchParams(values).toString();
  return `#${encodeURIComponent(path)}${query ? `?${query}` : ''}`;
}

function assetFixture(models) {
  const records = [...new Set(models.flatMap(asset => asset.models))].map(path => ({ path, size: 1 }));
  const structuredAssets = models.map(asset => ({
    ...asset,
    textures: [],
    sources: [],
  }));
  return `export const folderMetadata = {};\nexport const structuredAssets = ${JSON.stringify(structuredAssets)};\nexport default ${JSON.stringify(records)};`;
}

async function interceptInventory(page, models) {
  await page.route(url => decodeURIComponent(url.pathname).includes('virtual:asset-inventory'), route => route.fulfill({
    status: 200,
    contentType: 'text/javascript',
    body: assetFixture(models),
  }));
}

async function interceptModule(page, modulePath, source) {
  await page.route(url => url.pathname.endsWith(modulePath), route => route.fulfill({
    status: 200,
    contentType: 'text/javascript',
    body: source,
  }));
}

async function interceptPreviewModules(page) {
  await interceptModule(page, '/src/js/threejs/viewer.js', `
    export function showModel() { return () => {}; }
  `);
  await interceptModule(page, '/src/js/threejs/model-thumbnails.js', `
    export function mountRelatedModelPreviews() { return () => {}; }
  `);
}

test('keyboard related-model navigation updates heading and focus, then Back restores its scoped route', async ({ page }) => {
  const asset = {
    id: 'woodland-root-set',
    name: 'Woodland Root Set',
    family: 'woodland-roots',
    folder: rootFolder,
    models: [firstModel, secondModel],
    modelVariants: [
      { name: 'Root Arch A', paths: [firstModel] },
      { name: 'Root Arch B', paths: [secondModel] },
    ],
  };
  const initialHash = hashFor(firstModel, { asset: asset.id });
  await interceptInventory(page, [asset]);
  await interceptPreviewModules(page);
  await page.goto(`/${initialHash}`);

  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toHaveText(asset.name);
  const relatedModel = page.getByRole('link', { name: 'Root Arch B GLB' });
  await expect(relatedModel).toBeVisible();
  const targetHash = new URL(await relatedModel.getAttribute('href'), page.url()).hash;

  await relatedModel.focus();
  await expect(relatedModel).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe(targetHash);
  await expect(heading).toHaveText(asset.name);
  await expect(heading).toBeFocused();

  await page.goBack();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe(initialHash);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(asset.name);
});

test('material inspector abort releases a late model once without updating the retired route', async ({ page }) => {
  const firstAsset = {
    id: 'root-arch-a',
    name: 'Root Arch A Asset',
    family: 'woodland-roots',
    folder: rootFolder,
    models: [firstModel],
    modelVariants: [{ name: 'Root Arch A', paths: [firstModel] }],
  };
  const secondAsset = {
    id: 'root-arch-b',
    name: 'Root Arch B Asset',
    family: 'woodland-roots',
    folder: rootFolder,
    models: [secondModel],
    modelVariants: [{ name: 'Root Arch B', paths: [secondModel] }],
  };
  await interceptInventory(page, [firstAsset, secondAsset]);
  await interceptPreviewModules(page);
  await interceptModule(page, '/src/js/threejs/model-loading.js', `
    export function loadModel(url, type, { signal }) {
      window.__modelLoad = { url, type, signal };
      window.__modelLoadAborted = false;
      signal.addEventListener('abort', () => { window.__modelLoadAborted = true; }, { once: true });
      return new Promise(resolve => {
        window.__resolveLateModel = () => resolve({ marker: 'late-model' });
      });
    }
    export function disposeModel(model) {
      window.__disposedModels = [...(window.__disposedModels || []), model.marker];
    }
  `);
  await interceptModule(page, '/src/js/threejs/material-inspector.js', `
    export function showMaterialInspector(host) {
      window.__materialInspectorCalls = (window.__materialInspectorCalls || 0) + 1;
      host.textContent = 'Late inspector rendered';
      return () => {};
    }
  `);

  await page.goto(`/${hashFor(firstModel, { asset: firstAsset.id, view: 'material' })}`);
  await expect.poll(() => page.evaluate(() => Boolean(window.__modelLoad))).toBe(true);

  const relatedModel = page.getByRole('link', { name: 'Root Arch B GLB' });
  await relatedModel.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe(hashFor(secondModel, {}));
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(secondAsset.name);
  await expect.poll(() => page.evaluate(() => window.__modelLoadAborted)).toBe(true);

  await page.evaluate(() => window.__resolveLateModel());
  await expect.poll(() => page.evaluate(() => window.__disposedModels?.length || 0)).toBe(1);
  expect(await page.evaluate(() => window.__disposedModels)).toEqual(['late-model']);
  expect(await page.evaluate(() => window.__modelLoad.signal.aborted)).toBe(true);
  expect(await page.evaluate(() => window.__materialInspectorCalls || 0)).toBe(0);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(secondAsset.name);
  await expect(page.getByText('Late inspector rendered')).toHaveCount(0);
});
