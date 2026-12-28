import { expect, test } from '@playwright/test';

const pages = [
  { name: 'production', path: '/' },
  { name: 'styleguide', path: '/styleguide.html' },
];
const widths = [1280, 390];

for (const { name, path } of pages) {
  for (const width of widths) {
    test(`${name} theme follows system, persists selection, and matches header at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme: 'light' });
      await page.goto(path);

      const toggle = page.locator('[data-theme-toggle]');
      const root = page.locator('html');
      const expectMetaToMatchHeader = async () => {
        await expect.poll(() => page.evaluate(() => {
          const metaColor = document.querySelector('meta[name="theme-color"]')?.getAttribute('content');
          const headerColor = getComputedStyle(document.querySelector('.site-header')).backgroundColor;
          return metaColor === headerColor;
        })).toBe(true);
      };

      await expect(toggle).toHaveAttribute('aria-label', 'Switch to dark theme');
      await expect(root).not.toHaveAttribute('data-theme');
      await expectMetaToMatchHeader();

      await page.emulateMedia({ colorScheme: 'dark' });
      await expect(toggle).toHaveAttribute('aria-label', 'Switch to light theme');
      await expect(root).not.toHaveAttribute('data-theme');
      await expectMetaToMatchHeader();

      await page.emulateMedia({ colorScheme: 'light' });
      await expect(toggle).toHaveAttribute('aria-label', 'Switch to dark theme');
      await page.emulateMedia({ colorScheme: 'dark' });
      await expect(toggle).toHaveAttribute('aria-label', 'Switch to light theme');
      await toggle.click();

      await expect(root).toHaveAttribute('data-theme', 'light');
      await expect(toggle).toHaveAttribute('aria-label', 'Switch to dark theme');
      await expect.poll(() => page.evaluate(() => localStorage.getItem('asset-browser-theme'))).toBe('light');
      await expectMetaToMatchHeader();

      await page.reload();
      await expect(root).toHaveAttribute('data-theme', 'light');
      await expect(toggle).toHaveAttribute('aria-label', 'Switch to dark theme');
      await expectMetaToMatchHeader();

      await toggle.click();
      await expect(root).toHaveAttribute('data-theme', 'dark');
      await expect.poll(() => page.evaluate(() => localStorage.getItem('asset-browser-theme'))).toBe('dark');
      await expectMetaToMatchHeader();
    });
  }
}

test('theme toggle stays usable when browser storage is denied', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => {
    const denied = () => {
      throw new DOMException('Storage is unavailable', 'SecurityError');
    };
    Object.defineProperty(Storage.prototype, 'getItem', { configurable: true, value: denied });
    Object.defineProperty(Storage.prototype, 'setItem', { configurable: true, value: denied });
  });
  await page.goto('/');

  const toggle = page.locator('[data-theme-toggle]');
  await expect(toggle).toHaveAttribute('aria-label', 'Switch to dark theme');
  await toggle.click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(toggle).toHaveAttribute('aria-label', 'Switch to light theme');
});
