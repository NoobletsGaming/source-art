import { expect, test } from '@playwright/test';

async function stubDrawerInventory(page) {
  await page.route(
    url => decodeURIComponent(url.pathname).includes('virtual:asset-inventory'),
    route => route.fulfill({
      status: 200,
      contentType: 'text/javascript',
      body: `export const folderMetadata = {};
export const structuredAssets = [];
export default ${JSON.stringify([
        { path: 'items/Drawer Focus/Focus Fixture.blend', size: 1 },
      ])};`,
    }),
  );
}

test('desktop sidebar lets Tab continue into page content and does not consume Escape', async ({ page }) => {
  await stubDrawerInventory(page);
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');

  const sidebar = page.locator('#folder-drawer');
  const focusable = sidebar.locator('a[href]:visible, summary:visible, button:not([disabled]):visible');
  const lastSidebarControl = focusable.last();
  await lastSidebarControl.focus();
  await expect(lastSidebarControl).toBeFocused();

  await page.evaluate(() => {
    window.__drawerEscapePrevented = null;
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') window.__drawerEscapePrevented = event.defaultPrevented;
    }, { once: true });
  });
  await page.keyboard.press('Escape');
  await expect.poll(() => page.evaluate(() => window.__drawerEscapePrevented)).toBe(false);

  await lastSidebarControl.focus();
  await page.keyboard.press('Tab');
  await expect(page.locator('.workspace__content a[href]').first()).toBeFocused();
});

test('mobile drawer wraps Tab and Escape restores focus to its opener', async ({ page }) => {
  await stubDrawerInventory(page);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  const opener = page.getByRole('button', { name: 'Folders', exact: true });
  await opener.focus();
  await page.keyboard.press('Enter');

  const drawer = page.getByRole('dialog', { name: 'Folders' });
  await expect(drawer).toBeVisible();
  const focusable = drawer.locator('a[href]:visible, summary:visible, button:not([disabled]):visible');
  const first = focusable.first();
  const last = focusable.last();
  await expect(first).toHaveAttribute('data-close-folders', 'true');
  await expect(first).toBeFocused();

  await last.focus();
  await expect(last).toBeFocused();
  await page.evaluate(() => {
    window.__drawerTabPrevented = null;
    document.addEventListener('keydown', event => {
      if (event.key === 'Tab') window.__drawerTabPrevented = event.defaultPrevented;
    }, { once: true });
  });
  await page.keyboard.press('Tab');
  await expect.poll(() => page.evaluate(() => window.__drawerTabPrevented)).toBe(true);
  await expect(first).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(last).toBeFocused();

  await page.keyboard.press('Escape');
  await expect(drawer).toBeHidden();
  await expect(opener).toHaveAttribute('aria-expanded', 'false');
  await expect(opener).toBeFocused();
});
