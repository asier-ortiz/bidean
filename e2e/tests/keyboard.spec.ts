import { expect, test } from '@playwright/test';

/**
 * What only a keyboard shows, and no automatic check of the pages finds: where the focus goes and
 * whether it can be seen there.
 */

test('the skip link leads to the content of the page it is on', async ({ page }) => {
  await page.goto('/es/carretera/ap-68');
  // The map is drawn by the browser alone: once it is there, the page answers to the keyboard.
  await expect(page.locator('bd-live-map canvas')).toBeVisible();

  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Saltar al contenido' })).toBeFocused();
  await page.keyboard.press('Enter');

  // Still the road's page: a bare "#main" is read against the language's base address, and led to
  // the home page from every other one.
  await expect(page).toHaveURL(/\/es\/carretera\/ap-68$/);
  await expect(page.getByRole('main')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Todas las carreteras' })).toBeFocused();
});

test('a page reached from another takes the focus to its heading', async ({ page }) => {
  await page.goto('/es/');
  await expect(page.locator('bd-live-map canvas')).toBeVisible();

  // A link that stays where it was, at the foot of every page: the focus is not left on it.
  await page
    .getByRole('contentinfo')
    .getByRole('link', { name: /Acerca de Bidean/ })
    .focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/es\/acerca$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Acerca de Bidean' })).toBeFocused();

  // A town's heading waits for the town's name: it takes the focus as it comes.
  await page.goto('/es/carretera/ap-68');
  await expect(page.locator('bd-live-map canvas')).toBeVisible();
  await page.locator('.towns').getByRole('link', { name: 'Zambrana' }).focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/es\/localidad\/zambrana$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Tráfico en Zambrana' })).toBeFocused();
});

test('what the keyboard goes back to is never left under the header', async ({ page }) => {
  // A window short enough for every page to scroll, as one zoomed in is.
  await page.setViewportSize({ width: 900, height: 420 });
  for (const path of ['/es/', '/es/carretera/ap-68']) {
    await page.goto(path);
    await expect(page.locator('bd-live-map canvas')).toBeVisible();
    await page.waitForLoadState('networkidle');

    // From the foot of the page upwards, as Shift+Tab goes: each stop scrolls into view at the top,
    // where the header stays, and on a road's page its strip under it.
    for (let step = 1; step <= 45; step++) {
      await page.keyboard.press('Shift+Tab');
      const covered = await page.evaluate(() => {
        const stop = document.activeElement as HTMLElement;
        const box = stop.getBoundingClientRect();
        const over = document.elementFromPoint(box.left + box.width / 2, box.top + box.height / 2);
        const cover = over?.closest('.shell-header, .strip-slot');
        return cover && !cover.contains(stop)
          ? `${(stop.getAttribute('aria-label') ?? stop.textContent ?? '').trim().slice(0, 40)} under ${cover.className}`
          : null;
      });
      expect(covered, `${path}, ${step} stops back`).toBeNull();
    }
  }
});
