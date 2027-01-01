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
  await context.grantPermissions(['geolocation']);
  // "Usar mi ubicación", or "Actualizar ubicación" if the page saw the permission first.
  await page.getByRole('button', { name: /ubicación$/ }).click();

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

test('a refused position says how to allow it, and offers the search meanwhile', async ({
  page,
}) => {
  await page.goto('/es/cerca');
  await page.getByRole('button', { name: 'Usar mi ubicación' }).click();

  await expect(page.getByText('Este sitio no tiene permiso para usar tu ubicación')).toBeVisible();
  await expect(page.getByRole('heading', { name: /Incidencias a menos/ })).toHaveCount(0);
  // Not a dead end: a town's page says what that town has around it.
  await expect(page.getByText('Mientras tanto, busca tu localidad o tu carretera')).toBeVisible();
  await expect(page.getByLabel('Busca una carretera o una localidad')).toBeVisible();
  await expectAccessible(page);
});

test('a visitor who allowed it before sees what is near without asking', async ({
  page,
  context,
}) => {
  await context.grantPermissions(['geolocation']);
  await page.goto('/es/cerca');

  await expect(page.getByRole('heading', { name: 'Incidencias a menos de 10 km' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Actualizar ubicación' })).toBeVisible();
});

test('the home page leads to what is near', async ({ page }) => {
  await page.goto('/es/');
  await page.getByRole('link', { name: 'Cerca de ti' }).click();
  await expect(page.getByRole('heading', { name: 'Cerca de ti', level: 1 })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Usar mi ubicación' })).toBeVisible();
});
