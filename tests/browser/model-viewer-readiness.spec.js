import { expect, test } from '@playwright/test';

const modelPath = 'environment/woodland/root/SM_RootArch.glb';

async function installInventoryFixture(page) {
  await page.route(url => decodeURIComponent(url.pathname).includes('virtual:asset-inventory'), route => route.fulfill({
    status: 200,
    contentType: 'text/javascript',
    body: `export const folderMetadata = {};\nexport const structuredAssets = [];\nexport default ${JSON.stringify([
      { path: modelPath, size: 1 },
    ])};`,
  }));
}

async function installModelFixture(page) {
  await installInventoryFixture(page);
  await page.route(url => url.pathname.endsWith('/src/js/threejs/viewer.js'), route => route.fulfill({
    status: 200,
    contentType: 'text/javascript',
    body: `
      export function showModel(host, options) {
        window.__viewerHost = host;
        window.__viewerOptions = options;
        return () => {};
      }
    `,
  }));
}

async function openModel(page) {
  await installModelFixture(page);
  await page.goto(`/#${encodeURIComponent(modelPath)}`);
  await expect.poll(() => page.evaluate(() => Boolean(window.__viewerOptions))).toBe(true);
}

test('React keeps the model loader visible until the viewer reports readiness', async ({ page }) => {
  await openModel(page);

  const loading = page.getByText('Loading preview…', { exact: true });
  await expect(loading).toBeVisible();
  await page.evaluate(() => window.__viewerOptions.onSettled({ status: 'ready' }));
  await expect(loading).toHaveCount(0);
});

test('viewer failure ends React loading while leaving one in-stage failure status', async ({ page }) => {
  await openModel(page);

  const loading = page.getByText('Loading preview…', { exact: true });
  await expect(loading).toBeVisible();
  await page.evaluate(() => {
    const message = 'Preview failed. Synthetic loader error';
    const status = document.createElement('p');
    status.setAttribute('role', 'status');
    status.textContent = message;
    window.__viewerHost.append(status);
    window.__viewerOptions.onSettled({
      status: 'failure',
      kind: 'model-load',
      error: new Error('Synthetic loader error'),
      message,
    });
  });

  await expect(loading).toHaveCount(0);
  const failure = page.getByText('Preview failed. Synthetic loader error', { exact: true });
  await expect(failure).toHaveCount(1);
  await expect(failure).toBeVisible();
});

test('real viewer reports WebGL unavailability and settles React loading', async ({ page }) => {
  await installInventoryFixture(page);
  await page.addInitScript(() => {
    const originalGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function getContext(contextType, ...args) {
      if (['webgl', 'webgl2', 'experimental-webgl'].includes(String(contextType).toLowerCase())) return null;
      return originalGetContext.call(this, contextType, ...args);
    };
  });
  await page.goto(`/#${encodeURIComponent(modelPath)}`);

  const failure = page.getByText('WebGL is unavailable in this browser.', { exact: true });
  await expect(failure).toHaveCount(1);
  await expect(failure).toBeVisible();
  await expect(page.getByText('Loading preview…', { exact: true })).toHaveCount(0);
});
