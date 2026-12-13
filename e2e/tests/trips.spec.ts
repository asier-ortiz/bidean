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
