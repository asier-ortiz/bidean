import { expect, test } from '@playwright/test';

test('the data page draws the history', async ({ page }) => {
  await page.goto('/es/datos');
  // Charts are drawn in the browser, as SVG, once their code has loaded.
  const days = page.getByRole('region', { name: 'Día a día' });
  await expect(days.locator('svg').first()).toBeVisible();
  const roads = page.getByRole('region', { name: 'Carreteras con más incidencias' });
  await expect(roads.getByRole('link').first()).toBeVisible();

  await page.getByRole('group', { name: 'Tipo de incidencia' }).getByRole('button').nth(1).click();
  await expect(days.locator('svg').first()).toBeVisible();
});

test('a wide window made narrow keeps the page within it, its charts drawn again', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/es/datos');
  const chart = page.getByRole('region', { name: 'Día a día' }).locator('svg').first();
  await expect(chart).toBeVisible();

  // A chart is drawn at the width it has, in pixels: one that kept it would hold the page as wide.
  await page.setViewportSize({ width: 400, height: 800 });
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth)).toBe(400);
  await expect.poll(async () => (await chart.boundingBox())?.width ?? 0).toBeLessThan(400);
});
