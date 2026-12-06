import { expect, test } from '@playwright/test';

const firstPath = 'concepts/gallery/first.png';
const secondPath = 'concepts/gallery/second.png';
const galleryAsset = {
  id: 'concept-gallery',
  name: 'Concept Gallery Set',
  models: [],
  modelVariants: [],
  textures: [firstPath, secondPath],
  sources: [],
};

async function interceptGalleryFixture(page) {
  await page.route(
    url => decodeURIComponent(url.pathname).includes('virtual:asset-inventory'),
    route => route.fulfill({
      status: 200,
      contentType: 'text/javascript',
      body: `export const folderMetadata = {};\nexport const structuredAssets = ${JSON.stringify([galleryAsset])};\nexport default ${JSON.stringify([
        { path: firstPath, size: 1, name: 'First concept', id: 'image-first' },
        { path: secondPath, size: 1, name: 'Second concept', id: 'image-second' },
      ])};`,
    }),
  );
  await page.route(
    url => url.pathname.endsWith(`/resources/${firstPath}`) || url.pathname.endsWith(`/resources/${secondPath}`),
    route => {
      const isFirst = route.request().url().endsWith(firstPath);
      const [width, height] = isFirst ? [40, 20] : [80, 30];
      return route.fulfill({
        status: 200,
        contentType: 'image/svg+xml',
        body: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="${width}" height="${height}" fill="red"/></svg>`,
      });
    },
  );
}

async function expectSelectedImageDimensions(page) {
  await expect.poll(() => page.locator('.concept-gallery__image').evaluate(image => [image.naturalWidth, image.naturalHeight]))
    .toEqual([80, 30]);
}

async function expectSecondImageDetails(page) {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Second concept');
  await expect(page.locator('#details')).toHaveText('PNG · image-second · second.png');
  await expectSelectedImageDimensions(page);
}

async function expectInitialImageDetails(page) {
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(galleryAsset.name);
  await expect(page.locator('#details')).toHaveText(`PNG · ${galleryAsset.id} · first.png`);
  await expect.poll(() => page.locator('.concept-gallery__image').evaluate(image => [image.naturalWidth, image.naturalHeight]))
    .toEqual([40, 20]);
}

test('folder gallery preserves folder heading and details when another image is selected', async ({ page }) => {
  await interceptGalleryFixture(page);
  await page.goto(`/#${encodeURIComponent('concepts/gallery')}`);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('gallery');
  await expect(page.locator('#details')).toHaveText('0 folders · 2 files');
  await page.getByRole('button', { name: 'Show Second concept' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('gallery');
  await expect(page.locator('#details')).toHaveText('0 folders · 2 files');
  await expectSelectedImageDimensions(page);
});

test('asset-scoped gallery restores its initial metadata when the initial image is selected again', async ({ page }) => {
  await interceptGalleryFixture(page);
  await page.goto(`/#${encodeURIComponent(firstPath)}?asset=${galleryAsset.id}`);

  await expectInitialImageDetails(page);
  await page.getByRole('button', { name: 'Show Second concept' }).click();
  await expectSecondImageDetails(page);
  await page.getByRole('button', { name: 'Show First concept' }).click();
  await expectInitialImageDetails(page);
});
