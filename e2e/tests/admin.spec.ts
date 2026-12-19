import { Page, expect, test } from '@playwright/test';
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
  // The release the stack's images were built as (e2e/e2e.env): written into them, and read back.
  await expect(page.locator('.tile', { hasText: 'Versión' })).toContainText('local');
  await expectAccessible(page);

  await page.getByRole('button', { name: 'Salir' }).click();
  await expect(page.getByRole('button', { name: 'Entrar' })).toBeVisible();
});

test('the count of live pages follows a tab as it is hidden and shown', async ({
  page,
  context,
  isMobile,
}) => {
  test.skip(isMobile, "The count is the server's: one browser is enough");
  // The pages of earlier tests went with their browser, saying no goodbye: their streams are
  // counted until two heartbeats to them have failed, which this test waits out first.
  test.setTimeout(150_000);
  expect(password, 'BIDEAN_ADMIN_PASSWORD is not set: load e2e/.secrets.env').not.toBe('');
  await page.goto('/es/admin');
  await page.getByLabel('Usuario').fill('admin');
  await page.getByLabel('Contraseña').fill(password);
  await page.getByRole('button', { name: 'Entrar' }).click();
  await expect(page.getByRole('heading', { name: 'Fuentes' })).toBeVisible();

  const livePages = async () => {
    const status = await context.request.get('/api/v1/admin/status');
    return ((await status.json()) as { liveStreams: number }).liveStreams;
  };
  await expect.poll(livePages, { timeout: 90_000 }).toBe(1);

  const other = await context.newPage();
  await other.goto('/es/');
  await expect.poll(livePages).toBe(2);

  // To another tab and back, three times within one heartbeat (25 s): every time the page says
  // that it closed its stream, so the count never holds a stream that is gone.
  for (let trip = 0; trip < 3; trip++) {
    await setVisible(other, false);
    await expect.poll(livePages, { timeout: 5_000 }).toBe(1);
    await setVisible(other, true);
    await expect.poll(livePages, { timeout: 5_000 }).toBe(2);
  }
});

/** What switching tabs does to a page: in a test browser every page stays in view. */
async function setVisible(page: Page, visible: boolean): Promise<void> {
  await page.evaluate(
    (state) => {
      Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
      document.dispatchEvent(new Event('visibilitychange'));
    },
    visible ? 'visible' : 'hidden',
  );
}
