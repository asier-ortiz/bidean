import { expect, test, type Page } from '@playwright/test';
import { expectAccessible } from './support';

/**
 * Holds back the API's answers, the live stream apart, as a slow connection would: what a page
 * shows while its data comes is on the screen for a moment at most otherwise.
 */
async function slowApi(page: Page, ms: number): Promise<void> {
  await page.route('**/api/v1/**', async (route) => {
    if (!route.request().url().includes('/api/v1/live')) {
      await new Promise((resolve) => setTimeout(resolve, ms));
    }
    await route.continue().catch(() => undefined);
  });
}

test('a page opened by its address starts from what the server drew it with, and asks for none of it again', async ({
  page,
}) => {
  // What the server fetched to draw the page comes inside it. Without it the browser asked the API
  // for everything a second time, and the page went back to "loading" meanwhile.
  const asked: string[] = [];
  page.on('request', (request) => asked.push(new URL(request.url()).pathname));
  // Not the live stream's doing: it has every page ask again at each publication, which on this
  // stack is every three seconds. Without it, what the page asks for is what it needs to start.
  await page.route(/\/api\/v1\/live\?/, (route) => route.abort());
  await page.addInitScript(() => {
    // The road's own state, strip and cards: its history, lower down, loads when scrolled to.
    const seen = { loading: false };
    Object.assign(window, { seenLoading: seen });
    new MutationObserver(() => {
      seen.loading ||=
        document.querySelector('.status.loading, .strip-skeleton, bd-skeleton-cards') !== null;
    }).observe(document, { subtree: true, childList: true });
  });

  await page.goto('/es/carretera/ap-68');
  await expect(page.locator('bd-road-strip')).toBeVisible();
  await page.waitForLoadState('networkidle');

  const drawnWith = [
    '/api/v1/roads/AP-68',
    '/api/v1/incidents/active',
    '/api/v1/cameras',
    '/api/v1/passes',
    '/api/v1/meta/freshness',
  ];
  expect(asked.filter((path) => drawnWith.includes(path))).toEqual([]);
  expect(
    await page.evaluate(
      () => (window as unknown as { seenLoading: { loading: boolean } }).seenLoading.loading,
    ),
  ).toBe(false);
});

test('a town reached from a road keeps the room of what is coming, as shapes, until it comes', async ({
  page,
}) => {
  await page.goto('/es/carretera/ap-68');
  await page.waitForLoadState('networkidle');
  await slowApi(page, 3000);

  await page.locator('.towns').getByRole('link', { name: 'Zambrana' }).click();
  await expect(page).toHaveURL(/\/es\/localidad\/zambrana$/);

  // Nothing of the town is known yet, not even its name: its heading, its state, its list and its
  // map are shapes where each will be. In words, for whoever has the page read out, it is loading.
  const town = page.locator('bd-town-page');
  await expect(town.locator('.title-skeleton')).toBeVisible();
  await expect(town.locator('bd-skeleton-cards')).toBeVisible();
  await expect(town.locator('.skeleton-map')).toBeVisible();
  await expect(town.getByText('Cargando…')).toBeAttached();
  await expect(town.getByRole('heading', { level: 1 })).toHaveCount(0);
  await expectAccessible(page);

  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tráfico en Zambrana');
  await expect(town.locator('.status')).toContainText('Sin incidencias en vigor');
  await expect(town.locator('.skeleton, .skeleton-map, bd-skeleton-cards')).toHaveCount(0);
  await expect(town.getByText('Cargando…')).toHaveCount(0);
});

test('a road reached from the home page shows its heading at once, and shapes for the rest', async ({
  page,
}) => {
  await page.goto('/es/');
  await page.waitForLoadState('networkidle');
  await slowApi(page, 2000);

  const notable = page.getByRole('region', { name: 'Lo importante' });
  await notable.getByRole('link', { name: /Accidente.*AP-68.*km 30/ }).click();
  await expect(page).toHaveURL(/\/es\/carretera\/ap-68#incident-GUID_823563$/);

  // The address says which road it is: the heading needs no data. The strip keeps its room.
  const road = page.locator('bd-road-page');
  await expect(road.getByRole('heading', { level: 1 })).toHaveText('Estado de la AP-68 ahora');
  await expect(road.locator('.strip-skeleton')).toBeVisible();
  await expect(road.locator('bd-skeleton-cards')).toBeVisible();
  await expect(road.locator('.status').getByText('Cargando…')).toBeAttached();

  await expect(road.locator('.status')).toContainText(/\d+ incidencias? en vigor/);
  await expect(road.locator('bd-road-strip')).toBeVisible();
  await expect(road.locator('.strip-skeleton, bd-skeleton-cards')).toHaveCount(0);
});

test('the data page keeps its figures, dimmed, while another filter of them loads', async ({
  page,
}) => {
  await page.goto('/es/datos');
  const figures = page.locator('bd-data-page .content');
  const total = figures.locator('.tile .value').first();
  await expect(total).toBeVisible();
  const before = await total.textContent();
  await slowApi(page, 2000);

  await page.getByRole('group', { name: 'Tipo de incidencia' }).getByRole('button').nth(1).click();

  // The page neither empties under its filters nor draws its shapes again: it stays where it was.
  await expect(figures).toHaveClass(/refreshing/);
  await expect(total).toHaveText(before!);
  await expect(page.locator('bd-data-page .skeleton')).toHaveCount(0);
  await expect(page.locator('bd-data-page').getByText('Cargando…')).toHaveCount(0);

  await expect(figures).not.toHaveClass(/refreshing/);
});
