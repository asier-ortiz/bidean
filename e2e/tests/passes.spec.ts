import { expect, test } from '@playwright/test';
import { expectAccessible } from './support';

// The test feeds' bulletin, half an hour old: chains at Urkiola, caution on the BI-3148, Altube open.
test('the home page names the passes that ask something of drivers, and a road page all of its own', async ({
  page,
}) => {
  await page.goto('/es/');
  const passes = page.getByRole('group', { name: 'Puertos de montaña' });
  await expect(passes).toContainText('2 puertos piden precaución o cadenas, o están cerrados.');
  await expect(passes).toContainText('Urkiola');
  await expect(passes).toContainText(
    'Turismos: cadenas · Camiones: cerrado · Articulados: cerrado',
  );
  await expect(passes).toContainText('Nevando');
  // The bulletin names no pass: this one goes by the name the Traffic Directorate's page gives it.
  await expect(passes).toContainText('Morga');
  await expect(passes).not.toContainText('Puerto de la BI-3148');
  await expect(passes).not.toContainText('Altube');
  await expect(passes.getByRole('link', { name: /Urkiola/ })).toHaveAttribute(
    'href',
    '/es/carretera/bi-623',
  );
  await expectAccessible(page);

  await page.goto('/es/carretera/ap-68');
  const roadPasses = page.getByRole('region', { name: 'Puertos de montaña' });
  await expect(roadPasses).toContainText('Altube');
  await expect(roadPasses).toContainText('Abierto');
  await roadPasses.getByRole('link', { name: 'Todos los puertos de montaña' }).click();
  await expect(page).toHaveURL('/es/puertos');
});

test('the passes page counts those that ask something, lists every pass by province and finds one by name', async ({
  page,
}) => {
  await page.goto('/es/');
  await page
    .getByRole('link', {
      name: 'Puertos de montaña: 2 piden precaución o cadenas, o están cerrados',
    })
    .click();
  await expect(page).toHaveURL('/es/puertos');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Puertos de montaña');
  await expect(page.locator('.status')).toHaveText(
    '2 puertos de los 3 piden precaución o cadenas, o están cerrados.',
  );

  const restricted = page.getByRole('region', { name: 'Con precaución, cadenas o cerrados' });
  await expect(restricted.getByRole('listitem')).toHaveCount(2);
  await expect(restricted).toContainText('Urkiola');
  await expect(restricted).toContainText('Nevando');

  // Altube is open: among them all, in its province, and not among those that ask something.
  await expect(restricted).not.toContainText('Altube');
  await expect(page.getByRole('region', { name: /^Álava/ })).toContainText('Altube');
  const bizkaia = page.getByRole('region', { name: /^Bizkaia/ });
  await expect(bizkaia.getByRole('listitem')).toHaveCount(2);

  await page.getByLabel('Filtrar por nombre o carretera').fill('urki');
  await expect(bizkaia.getByRole('listitem')).toHaveCount(1);
  await expect(page.getByRole('region', { name: /^Álava/ })).toHaveCount(0);
  await expect(bizkaia.getByRole('link', { name: /Urkiola/ })).toHaveAttribute(
    'href',
    '/es/carretera/bi-623',
  );

  // To the pass's road and back: the list is as short as it was left, the name still in the box.
  await bizkaia.getByRole('link', { name: /Urkiola/ }).click();
  await expect(page).toHaveURL('/es/carretera/bi-623');
  await page.goBack();
  await expect(page.getByLabel('Filtrar por nombre o carretera')).toHaveValue('urki');
  await expect(bizkaia.getByRole('listitem')).toHaveCount(1);
});
