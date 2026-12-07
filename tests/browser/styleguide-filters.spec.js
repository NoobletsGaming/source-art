import { expect, test } from '@playwright/test';

test('same-folder fixture file navigation clears filters and keeps list focus', async ({ page }) => {
  await page.goto('/styleguide.html#guide/concepts%2Fmeadow-studies');

  const demo = page.locator('#guide-browser-demo');
  const listView = demo.getByRole('button', { name: 'List view' });
  await listView.focus();
  await page.keyboard.press('Enter');
  await expect(listView).toHaveAttribute('aria-pressed', 'true');

  const filter = demo.getByRole('searchbox', { name: 'Filter in this folder' });
  await filter.fill('Bellflower');
  const details = demo.locator('details.tag-filter');
  const menu = details.locator('summary');
  await menu.press('Enter');

  const flora = demo.getByRole('checkbox', { name: 'Flora', exact: true });
  await flora.focus();
  await page.keyboard.press('Space');
  await expect(flora).toBeChecked();
  await expect(demo.getByRole('checkbox', { name: 'Reference', exact: true })).toHaveCount(1);
  const filterStatus = demo.getByRole('status').first();
  await expect(filterStatus).toContainText(/results? in this folder/);

  const integratedSectionLink = page
    .getByRole('navigation', { name: 'Styleguide sections' })
    .getByRole('link', { name: 'Integrated browser', exact: true });
  await integratedSectionLink.click();
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#styleguide-integrated');
  await expect(demo.getByRole('navigation', { name: 'Current location' })
    .getByRole('link', { name: 'Meadow studies', exact: true })).toHaveAttribute('aria-current', 'location');
  await expect(listView).toHaveAttribute('aria-pressed', 'true');
  await expect(filter).toHaveValue('Bellflower');
  await expect(details).not.toHaveAttribute('open');
  await expect(menu).toHaveAttribute('aria-label', 'Filter by tags, 1 selected');
  await expect(filterStatus).toContainText(/results? in this folder/);

  const file = demo.getByRole('link', { name: /^Bellflower study / });
  await file.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.location.hash)).toContain('bellflower-study.svg');

  await expect(file).toBeFocused();
  await expect(filter).toHaveValue('');
  await details.locator('summary').press('Enter');
  await expect(flora).not.toBeChecked();
  await expect(listView).toHaveAttribute('aria-pressed', 'true');
  await expect(filterStatus).toBeEmpty();
});

test('tag details close when fixture navigation changes the labels', async ({ page }) => {
  await page.goto('/styleguide.html#guide/concepts%2Fmeadow-studies');

  const demo = page.locator('#guide-browser-demo');
  const details = demo.locator('details.tag-filter');
  const trigger = details.locator('summary');
  await trigger.press('Enter');
  await expect(details).toHaveAttribute('open', '');

  const tree = demo.getByRole('navigation', { name: 'Source folders' });
  const audio = tree.getByRole('link', { name: 'Audio', exact: true });
  await audio.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#guide/audio');
  await expect(details).toBeHidden();
  await expect(details).not.toHaveAttribute('open');

  const soundEffects = tree.getByRole('link', { name: 'Sound Effects', exact: true });
  await soundEffects.focus();
  await page.keyboard.press('Enter');
  await expect.poll(() => page.evaluate(() => window.location.hash)).toBe('#guide/audio%2Fsfx');
  await expect(details).toBeVisible();
  await expect(details).not.toHaveAttribute('open');
});
