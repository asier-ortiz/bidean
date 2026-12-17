import { expect, test } from '@playwright/test';
import { expectAccessible } from './support';

test('a road followed from its page shows on the home page until the list unfollows it', async ({
  page,
}) => {
  await page.goto('/es/carretera/ap-68');
  await page.getByRole('button', { name: 'Seguir', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Siguiendo' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );

  await page.goto('/es/');
  const mine = page.getByRole('region', { name: 'Tus carreteras' });
  await expect(mine.getByRole('link', { name: /AP-68/ })).toBeVisible();
  await expectAccessible(page);

  await page.goto('/es/carreteras');
  await page.getByRole('button', { name: 'Dejar de seguir la AP-68' }).click();
  await expect(page.getByRole('button', { name: 'Seguir la AP-68' })).toBeVisible();

  await page.goto('/es/');
  await expect(
    page.getByRole('link', { name: /Sigue las carreteras por las que vas/ }),
  ).toBeVisible();
  await expect(page.getByRole('region', { name: 'Tus carreteras' })).toHaveCount(0);
});

test('a road followed one way, from its page showing that way, shows so on the home page', async ({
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
  await page.getByRole('button', { name: 'Seguir', exact: true }).click();
  const followedWay = page.getByLabel('Sentido que sigues');
  await expect(followedWay).toHaveValue('DECREASING');
  await expectAccessible(page);

  await page.goto('/es/');
  const road = page
    .getByRole('region', { name: 'Tus carreteras' })
    .getByRole('link', { name: /AP-68/ });
  await expect(road).toContainText(`Hacia ${firstTown}`);

  // Both ways again.
  await page.goto('/es/carretera/ap-68');
  await followedWay.selectOption({ label: 'Los dos sentidos' });
  await page.goto('/es/');
  await expect(road).toBeVisible();
  await expect(road).not.toContainText('Hacia');
});
