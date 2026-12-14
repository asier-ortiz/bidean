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
