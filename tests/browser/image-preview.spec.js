import { expect, test } from '@playwright/test';

const imagePath = 'test-fixtures/missing-preview.png';
const textPath = 'test-fixtures/notes.txt';

test('image preview failure stays scoped to its file and leaves download available', async ({ page }) => {
  await page.route(
    url => decodeURIComponent(url.pathname).includes('virtual:asset-inventory'),
    route => route.fulfill({
      status: 200,
      contentType: 'text/javascript',
      body: `export const folderMetadata = {};\nexport const structuredAssets = [];\nexport default ${JSON.stringify([
        { path: imagePath, size: 1 },
        { path: textPath, size: 1 },
      ])};`,
    }),
  );
  await page.route(
    url => url.pathname.endsWith(`/resources/${imagePath}`),
    route => route.fulfill({ status: 404, body: 'missing fixture image' }),
  );
  await page.goto(`/#${encodeURIComponent(imagePath)}`);

  const preview = page.locator('.asset-preview');
  await expect(preview.getByRole('status')).toHaveText('Image preview unavailable for this file.');
  const download = page.getByRole('link', { name: 'Download source' });
  await expect(download).toHaveAttribute('href', `/resources/${imagePath}`);
  await expect(download).toHaveAttribute('download', 'missing-preview.png');

  await page.evaluate(path => { window.location.hash = `#${encodeURIComponent(path)}`; }, textPath);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('notes.txt');
  await expect(page.locator('.asset-preview [role="status"]')).toHaveCount(0);
  await expect(page.getByText('Open the source file to inspect it.')).toBeVisible();
  await expect(download).toHaveAttribute('href', `/resources/${textPath}`);
});
