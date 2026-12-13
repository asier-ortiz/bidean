import { expect, test } from '@playwright/test';
import { expectAccessible } from './support';

const password = process.env['E2E_ADMIN_PASSWORD'] ?? 'e2e-admin';

test('the admin area asks for the password and then shows the feeds', async ({ page }) => {
  await page.goto('/es/admin');
  await page.getByLabel('Usuario').fill('admin');
  await page.getByLabel('Contraseña').fill('not-the-password');
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('alert')).toHaveText('Usuario o contraseña incorrectos.');
  await expectAccessible(page);

  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Fuentes' })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Importaciones del histórico' })).toBeVisible();
  await expectAccessible(page);

  await page.getByRole('button', { name: 'Salir' }).click();
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
});
