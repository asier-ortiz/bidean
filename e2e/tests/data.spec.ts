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
