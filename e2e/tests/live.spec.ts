import { expect, test } from '@playwright/test';
import { resetScenario, setScenario } from './support';

test.afterEach(async () => {
  await resetScenario();
});

test('an accident appears on the road page as it happens, and goes when it clears', async ({
  page,
}) => {
  await page.goto('/es/carretera/gi-20');
  const now = page.getByRole('region', { name: 'Ahora' });
  await expect(now).toContainText('Nada que destacar');

  // The next DATEX publication carries an accident on the GI-20; the page hears of it through the
  // live stream, with no reload.
  await setScenario('accident');
  const accident = now.getByRole('listitem').filter({ hasText: 'Accidente' });
  await expect(accident).toBeVisible({ timeout: 30_000 });
  await expect(accident).toContainText('km 8');

  // Gone from the publications: cleared after two absences, and off the page.
  await setScenario('Started');
  await expect(accident).toHaveCount(0, { timeout: 30_000 });
  await expect(now).toContainText('Nada que destacar');
});
