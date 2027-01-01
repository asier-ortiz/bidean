import { expect, test, type Locator } from '@playwright/test';
import { pressTab } from './support';

// What a phone lays out its own way. Where a finger scrolls (the "mobile" project), the home page's
// main roads are one row that goes on past the screen's edge; a mouse cannot swipe, so a desktop
// window made as narrow keeps them wrapped.

test('on a phone the main roads are one row that scrolls, within a page as wide as the screen', async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'a row that only a finger scrolls');
  await page.goto('/es/');
  const roads = page.getByRole('navigation', { name: 'Carreteras principales' }).getByRole('link');
  await expect(roads.first()).toBeVisible();
  const width = page.viewportSize()?.width ?? 0;
  const boxes = await roads.evaluateAll((links) =>
    links.map((link) => {
      const box = link.getBoundingClientRect();
      return { top: Math.round(box.top), right: box.right };
    }),
  );

  // One row, longer than the screen, which the page does not grow with.
  expect(new Set(boxes.map((box) => box.top)).size).toBe(1);
  expect(boxes.at(-1)?.right).toBeGreaterThan(width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);

  // The keyboard brings each road wholly into the row: none is left cut by the screen's edge.
  await roads.first().focus();
  await pressTab(page, true);
  await pressTab(page);
  for (let index = 0; index < boxes.length; index++) {
    const road = roads.nth(index);
    await expect(road).toBeFocused();
    const box = await road.boundingBox();
    expect(box?.x, `road ${index + 1}`).toBeGreaterThanOrEqual(0);
    expect((box?.x ?? 0) + (box?.width ?? 0), `road ${index + 1}`).toBeLessThanOrEqual(width);
    await pressTab(page);
  }

  // A road out of sight is a swipe and a tap away.
  const last = roads.last();
  const address = await last.getAttribute('href');
  await last.scrollIntoViewIfNeeded();
  await last.tap();
  await expect(page).toHaveURL(new RegExp(`${address}$`));
});

test("on a phone the two buttons share a row, and the link to every road ends the main roads' line", async ({
  page,
  isMobile,
}) => {
  test.skip(!isMobile, 'where the three do not fit one row');
  // Spanish and Basque: the two languages whose three did not fit, and left the link a row of its own.
  const homes = [
    {
      path: '/es/',
      buttons: ['Cerca de ti', 'Tu trayecto'],
      all: 'Todas las carreteras',
      caption: 'Carreteras principales',
    },
    {
      path: '/eu/',
      buttons: ['Zure inguruan', 'Zure ibilbidea'],
      all: 'Errepide guztiak',
      caption: 'Errepide nagusiak',
    },
  ];
  for (const home of homes) {
    await page.goto(home.path);
    const box = async (locator: Locator) => (await locator.boundingBox())!;
    const middle = async (locator: Locator) => {
      const { y, height } = await box(locator);
      return y + height / 2;
    };
    const [near, trip] = home.buttons.map((name) => page.getByRole('link', { name, exact: true }));
    // One link, not two: its other place, beside the buttons, is for wider screens.
    const all = page.getByRole('link', { name: home.all, exact: true });
    const caption = page.getByText(home.caption, { exact: true });
    const roads = page.getByRole('navigation', { name: home.caption }).getByRole('link');
    await expect(all).toBeVisible();
    await expect(roads.first()).toBeVisible();

    expect(Math.abs((await middle(near)) - (await middle(trip))), home.path).toBeLessThan(1);
    expect(Math.abs((await middle(all)) - (await middle(caption))), home.path).toBeLessThan(1);

    // As tall as a finger asks, between the buttons and the roads without lying over either.
    const link = await box(all);
    const button = await box(trip);
    expect(link.height, home.path).toBeGreaterThanOrEqual(44);
    expect(link.y, home.path).toBeGreaterThanOrEqual(button.y + button.height);
    expect(link.y + link.height, home.path).toBeLessThanOrEqual((await box(roads.first())).y + 0.5);
    const width = page.viewportSize()?.width ?? 0;
    expect(link.x + link.width, home.path).toBeLessThanOrEqual(width);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(width);
  }
});

test('a desktop window made as narrow as a phone keeps the main roads wrapped', async ({
  page,
  isMobile,
}) => {
  test.skip(isMobile, 'a window with a mouse, not a phone');
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/es/');
  const roads = page.getByRole('navigation', { name: 'Carreteras principales' }).getByRole('link');
  await expect(roads.first()).toBeVisible();
  const boxes = await roads.evaluateAll((links) =>
    links.map((link) => {
      const box = link.getBoundingClientRect();
      return { top: Math.round(box.top), right: box.right };
    }),
  );

  // Several rows, each within the window: nothing there to swipe.
  expect(new Set(boxes.map((box) => box.top)).size).toBeGreaterThan(1);
  expect(Math.max(...boxes.map((box) => box.right))).toBeLessThanOrEqual(390);
});

test('"both ways" takes its short name on a narrow screen, and is read out by it', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto('/es/carretera/ap-68');
  const ways = page.getByRole('group', { name: 'Sentido' });

  // One option answers to "both", by the name in sight: the other name is not there to be read.
  await expect(ways.getByRole('radio', { name: 'Ambos', exact: true })).toBeChecked();
  await expect(ways.getByRole('radio', { name: 'Los dos sentidos' })).toHaveCount(0);
  await expect(ways.getByText('Ambos', { exact: true })).toBeVisible();
  await expect(ways.getByText('Los dos sentidos')).toBeHidden();

  // Where there is room for it beside the two towns, its whole name.
  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(ways.getByRole('radio', { name: 'Los dos sentidos', exact: true })).toBeChecked();
  await expect(ways.getByRole('radio', { name: 'Ambos', exact: true })).toHaveCount(0);
  await expect(ways.getByText('Ambos', { exact: true })).toBeHidden();
});
