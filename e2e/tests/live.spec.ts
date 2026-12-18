import { expect, test } from '@playwright/test';
import { resetScenario, setScenario } from './support';

test.afterEach(async () => {
  await resetScenario();
});

test('an accident appears on the road page as it happens, and goes when it clears', async ({
  page,
  context,
}) => {
  await page.goto('/es/carretera/gi-20');
  const now = page.getByRole('region', { name: 'Ahora' });
  await expect(now).toContainText('Nada que destacar');
  // The page of the town the accident will be in, open beside the road's.
  const town = await context.newPage();
  await town.goto('/es/localidad/donostia-san-sebastian');
  const inTown = town.getByRole('region', { name: 'Ahora' });
  await expect(inTown).toContainText('Nada que destacar');

  // The next DATEX publication carries an accident on the GI-20; the page hears of it through the
  // live stream, with no reload.
  await setScenario('accident');
  const accident = now.getByRole('listitem').filter({ hasText: 'Accidente' });
  await expect(accident).toBeVisible({ timeout: 30_000 });
  await expect(accident).toContainText('km 8');
  // The town's page hears of it too: it lies within Donostia's limits.
  const there = inTown.getByRole('listitem').filter({ hasText: 'Accidente' });
  await expect(there).toBeVisible({ timeout: 30_000 });
  await expect(there).toContainText('GI-20');

  // Gone from the publications: cleared after two absences, and off the page.
  await setScenario('Started');
  await expect(accident).toHaveCount(0, { timeout: 30_000 });
  await expect(there).toHaveCount(0, { timeout: 30_000 });
  await expect(now).toContainText('Nada que destacar');
});
