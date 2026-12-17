import { expect, test } from '@playwright/test';
import { expectAccessible } from './support';

test('a trip is saved in the browser, survives a reload, and can be shared and removed', async ({
  page,
}) => {
  await page.goto('/es/trayectos');
  await page.getByRole('button', { name: 'Crear un trayecto' }).click();

  await page.getByLabel('Nombre').fill('Casa → trabajo');
  await page.getByLabel('Carretera').fill('AP-68');
  await page.getByLabel('Desde km').fill('20');
  await page.getByLabel('Hasta km').fill('40');
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Guardar' }).click();

  const trip = page.getByRole('listitem').filter({ hasText: 'Casa → trabajo' });
  await expect(trip).toBeVisible();
  await expect(trip.getByRole('link', { name: /AP-68/ })).toBeVisible();

  await page.reload();
  await expect(trip).toBeVisible();

  await trip.getByRole('button', { name: 'QR' }).click();
  const qr = page.getByRole('dialog', { name: 'Código QR del trayecto' });
  await expect(qr).toBeVisible();
  await qr.getByRole('button', { name: 'Cerrar' }).click();
  await expect(qr).toBeHidden();

  await trip.getByRole('button', { name: 'Borrar' }).click();
  await expect(trip).toHaveCount(0);
  await page.getByRole('button', { name: 'Deshacer' }).click();
  await expect(trip).toBeVisible();
});

test('a shared link offers the trip to save', async ({ page }) => {
  await page.goto('/es/trayectos?n=' + encodeURIComponent('Al puerto') + '&r=GI-20:5-10');
  const shared = page.getByRole('region', { name: 'Te han compartido un trayecto' });
  await expect(shared).toContainText('Al puerto');
  await shared.getByRole('button', { name: 'Guardar en mis trayectos' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Al puerto' })).toBeVisible();
});

test('a road taken one way leaves out what only concerns the other way', async ({
  page,
  request,
}) => {
  // Decreasing kilometres head for the road's first town, whatever names it in the test data.
  const [firstTown] = (await (await request.get('/api/v1/roads/ap-68')).json()).towns;
  await page.goto('/es/carretera/ap-68');
  const ways = page.getByRole('group', { name: 'Sentido' });
  await expect(ways.getByRole('radio', { name: 'Los dos sentidos' })).toBeChecked();
  // Works towards Zaragoza, which the AP-68 heads for as its kilometres grow.
  const towardsZaragoza = page.locator('bd-incident-card').filter({ hasText: 'Sentido Zaragoza' });
  await expect(towardsZaragoza.first()).toBeVisible();

  await ways.getByRole('radio', { name: `Hacia ${firstTown}` }).check();
  await expect(towardsZaragoza).toHaveCount(0);
  await expectAccessible(page);

  await page.getByRole('link', { name: 'Añadir a un trayecto' }).click();
  await expect(page.getByLabel('Sentido')).toHaveValue('DECREASING');
  await page.getByLabel('Nombre').fill('Vuelta a casa');
  await page.getByRole('button', { name: 'Guardar' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: 'Vuelta a casa' })).toContainText(
    `Hacia ${firstTown}`,
  );
});
