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
