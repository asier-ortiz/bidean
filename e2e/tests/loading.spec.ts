import { expect, test, type Page } from '@playwright/test';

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
