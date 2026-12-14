import { expect, test } from '@playwright/test';
import { expectAccessible } from './support';

// Next to the BI-637 at La Avanzada, where the test feeds have cameras.
test.use({ geolocation: { latitude: 43.3155, longitude: -2.9705, accuracy: 25 } });

test('what is near is worked out on the device, which never sends the position', async ({
  page,
  context,
}) => {
  const requests: string[] = [];
  page.on('request', (request) => requests.push(request.url()));

  await page.goto('/es/cerca');
  await page.getByRole('button', { name: 'Usar mi ubicación' }).click();
  await expect(page.getByText('No tienes permitido el uso de tu ubicación')).toBeVisible();

  await context.grantPermissions(['geolocation']);
  await page.getByRole('button', { name: 'Usar mi ubicación' }).click();

  await expect(page.getByRole('heading', { name: 'Incidencias a menos de 10 km' })).toBeVisible();
  const roads = page.getByRole('region', { name: 'Carreteras cerca' });
  await expect(roads.getByRole('link', { name: /BI-637/ }).first()).toBeVisible();
  await expect(page.getByRole('region', { name: 'Cámaras cerca' })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole('radio', { name: '25 km' }).check();
  await expect(page.getByRole('heading', { name: 'Incidencias a menos de 25 km' })).toBeVisible();

  // Not in the API's requests, nor in any other.
  expect(requests.filter((url) => /43\.31|2\.97/.test(url))).toEqual([]);
});

test('the home page leads to what is near', async ({ page }) => {
  await page.goto('/es/');
  await page.getByRole('link', { name: 'Qué hay cerca de mí' }).click();
  await expect(page.getByRole('heading', { name: 'Cerca de ti', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Usar mi ubicación' })).toBeVisible();
});
