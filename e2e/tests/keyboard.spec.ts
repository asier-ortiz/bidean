import { expect, test, type Locator } from '@playwright/test';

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

test('that heading has a ring around it only for who gets about with the Tab key', async ({
  page,
}) => {
  await page.goto('/es/');
  await expect(page.locator('bd-live-map canvas')).toBeVisible();
  const ring = (heading: Locator) => heading.evaluate((el) => getComputedStyle(el).outlineStyle);

  // A road looked for and picked with Enter, as on a phone's keyboard. Left to itself the browser
  // rings the heading, since the search box the focus comes from shows it: on a phone that ring
  // stayed, around a heading nobody could press.
  const search = page.getByRole('search').getByRole('combobox');
  await search.fill('ap68');
  await search.press('Enter');
  const road = page.getByRole('heading', { level: 1, name: 'Estado de la AP-68 ahora' });
  await expect(road).toBeFocused();
  expect(await ring(road)).toBe('none');

  // The Tab key since: who gets about with it is shown where the next press starts from, on a
  // heading that comes after its page too, as a town's does.
  await page.keyboard.press('Tab');
  await page.locator('.towns').getByRole('link', { name: 'Zambrana' }).focus();
  await page.keyboard.press('Enter');
  const town = page.getByRole('heading', { level: 1, name: 'Tráfico en Zambrana' });
  await expect(town).toBeFocused();
  expect(await ring(town)).toBe('solid');

  // And a click or a tap since leaves the next one bare again.
  await page
    .getByRole('contentinfo')
    .getByRole('link', { name: /Acerca de Bidean/ })
    .click();
  const about = page.getByRole('heading', { level: 1, name: 'Acerca de Bidean' });
  await expect(about).toBeFocused();
  expect(await ring(about)).toBe('none');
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
