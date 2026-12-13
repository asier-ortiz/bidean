import { expect, test } from '@playwright/test';
import { expectAccessible } from './support';

// Generated for each stack by `make e2e-up` (e2e/.secrets.env) or the e2e workflow.
const password = process.env['BIDEAN_ADMIN_PASSWORD'] ?? '';

test('the admin area asks for the password and then shows the feeds', async ({ page }) => {
  expect(password, 'BIDEAN_ADMIN_PASSWORD is not set: load e2e/.secrets.env').not.toBe('');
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
