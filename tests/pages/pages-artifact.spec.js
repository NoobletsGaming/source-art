import { expect, test } from '@playwright/test';

const imagePath = 'concepts/maps/FirstSteps Top Down.png';

test('Pages artifact opens an encoded concept image route and serves the original PNG', async ({ page }) => {
  await page.goto(`./#${encodeURIComponent(imagePath)}`);

  const heading = page.getByRole('heading', { level: 1 });
  await expect(heading).toBeVisible();
  await expect(heading).toContainText(/top down/i);
  await expect(page.locator('[data-viewer-root]')).toBeVisible();

  const image = page.locator('.concept-gallery__image');
  await expect(image).toBeVisible();
  await expect.poll(() => image.evaluate(element => element.naturalWidth)).toBeGreaterThan(0);
  await expect.poll(() => image.evaluate(element => element.naturalHeight)).toBeGreaterThan(0);

  const imageSource = await image.getAttribute('src');
  expect(imageSource).toBeTruthy();
  const imageURL = new URL(imageSource, page.url());
  expect(imageURL.pathname).toBe(`/source-art/resources/${imagePath.replaceAll(' ', '%20')}`);
  const response = await page.request.get(imageURL.href);
  expect(response.ok()).toBe(true);
  expect(response.headers()['content-type']).toMatch(/^image\/png(?:;|$)/i);
  const bytes = await response.body();
  expect([...bytes.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
});
