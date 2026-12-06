import { expect, test } from '@playwright/test';

test('keyboard opens a folder asset and browser Back restores its list view', async ({ page }) => {
  await page.goto('/');

  const listView = page.getByRole('button', { name: 'List view' });
  await listView.focus();
  await page.keyboard.press('Enter');
  await expect(listView).toHaveAttribute('aria-pressed', 'true');

  const tree = page.getByRole('navigation', { name: 'Source folders' });
  const listing = page.locator('[data-listing-root]');
  const viewer = page.locator('[data-viewer-root]');
  const items = tree.getByRole('link', { name: 'Items', exact: true });
  const itemsHash = new URL(await items.getAttribute('href'), page.url()).hash;
  await items.focus();
  await expect(items).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe(itemsHash);
  await expect(listing).toBeVisible();
  await expect(viewer).toBeHidden();

  const pickupFolder = listing.getByRole('link', { name: 'Strawberry Pickup, 1 file', exact: true });
  const folderHash = new URL(await pickupFolder.getAttribute('href'), page.url()).hash;
  await pickupFolder.focus();
  await expect(pickupFolder).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe(folderHash);
  await expect(listing).toBeVisible();
  await expect(viewer).toBeHidden();

  const asset = listing.getByRole('link', { name: 'StrawberryPickup.blend BLEND', exact: true });
  const assetHash = new URL(await asset.getAttribute('href'), page.url()).hash;
  await asset.focus();
  await expect(asset).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe(assetHash);
  await expect(viewer).toBeVisible();
  await expect(listing).toBeHidden();

  await page.goBack();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe(folderHash);
  await expect(listing).toBeVisible();
  await expect(viewer).toBeHidden();
  await expect(listView).toHaveAttribute('aria-pressed', 'true');
});

test('search opens focused and Escape returns focus to its opener', async ({ page }) => {
  await page.goto('/');

  const trigger = page.getByRole('button', { name: 'Find an asset' });
  await trigger.focus();
  await page.keyboard.press('Enter');

  const search = page.getByRole('searchbox', { name: 'Search by name, path or asset ID' });
  await expect(search).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(trigger).toBeFocused();
});

test('spotlight reports fixture result count and Enter opens the focused result', async ({ page }) => {
  const targetPath = 'search-fixtures/visible/spotlight-contract.png';
  const hiddenPath = 'search-fixtures/hidden/spotlight-contract.png';
  const targetName = 'Spotlight Contract Target';
  await page.route(
    url => decodeURIComponent(url.pathname).includes('virtual:asset-inventory'),
    route => route.fulfill({
      status: 200,
      contentType: 'text/javascript',
      body: `export const folderMetadata = ${JSON.stringify({
        'search-fixtures/hidden': { hidden: true },
      })};\nexport const structuredAssets = [];\nexport default ${JSON.stringify([
        { path: targetPath, size: 1, name: targetName },
        { path: hiddenPath, size: 1, name: targetName },
      ])};`,
    }),
  );
  await page.goto('/');

  const trigger = page.getByRole('button', { name: 'Find an asset' });
  await trigger.focus();
  await page.keyboard.press('Enter');
  const dialog = page.getByRole('dialog', { name: 'Find an asset' });
  const search = page.getByRole('searchbox', { name: 'Search by name, path or asset ID' });
  await search.fill(targetName);

  await expect(dialog.getByRole('status')).toHaveText('1 match');
  await expect(dialog.getByRole('link')).toHaveCount(1);
  const result = dialog.getByRole('link', { name: new RegExp(targetName) });
  await expect(result).toHaveAttribute('href', `#${encodeURIComponent(targetPath)}`);
  await search.press('ArrowDown');
  await expect(result).toBeFocused();
  await page.keyboard.press('Enter');

  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe(`#${encodeURIComponent(targetPath)}`);
  await expect(dialog).not.toBeVisible();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(targetName);
  await expect(page.locator('[data-viewer-root]')).toBeVisible();
});
