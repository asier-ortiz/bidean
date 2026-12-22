import { expect, test } from '@playwright/test';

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
