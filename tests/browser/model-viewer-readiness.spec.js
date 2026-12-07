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
        window.__viewerMountCount = (window.__viewerMountCount || 0) + 1;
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

test('slot selection updates the route without remounting and Back returns to the folder', async ({ page }) => {
  const folderPath = modelPath.split('/').slice(0, -1).join('/');
  const folderHash = `#${encodeURIComponent(folderPath)}`;
  const modelHash = `#${encodeURIComponent(modelPath)}`;
  await installModelFixture(page);
  await page.goto(`/?keep=preserved${folderHash}`);

  const modelLink = page.locator(`a[href="${modelHash}"]`);
  await expect(modelLink).toBeVisible();
  await modelLink.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe(modelHash);
  await expect.poll(() => page.evaluate(() => window.__viewerMountCount || 0)).toBe(1);
  await page.evaluate(() => window.__viewerOptions.onSettled({ status: 'ready' }));
  await page.evaluate(() => {
    window.__savedSelectSlot = window.__viewerOptions.onSelectSlot;
    window.__viewerOptions.onSelectSlot('slot:first-material');
  });

  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe(`${modelHash}?slot=slot%3Afirst-material`);
  await page.evaluate(() => window.__viewerOptions.onSelectSlot('slot:second-material'));
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe(`${modelHash}?slot=slot%3Asecond-material`);
  await expect.poll(() => page.evaluate(() => ({
    mounts: window.__viewerMountCount,
    sameHost: window.__viewerHost === document.querySelector('.workspace__viewer-content'),
    search: window.location.search,
  }))).toEqual({ mounts: 1, sameHost: true, search: '?keep=preserved' });

  await page.goBack();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe(folderHash);
  await page.evaluate(() => window.__savedSelectSlot('slot:stale-material'));
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe(folderHash);
  await expect(page.locator('[data-viewer-root]')).toBeHidden();
  await expect.poll(() => page.evaluate(() => window.location.search)).toBe('?keep=preserved');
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
