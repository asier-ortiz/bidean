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
  // The bulletin names no pass, and OpenStreetMap none near this one.
  await expect(passes).toContainText('Puerto de la BI-3148 hacia Morga');
  await expect(passes).not.toContainText('Altube');
  await expect(passes.getByRole('link', { name: /Urkiola/ })).toHaveAttribute(
    'href',
    '/es/carretera/bi-623',
  );
  await expectAccessible(page);

  await page.goto('/es/carretera/ap-68');
  const roadPasses = page.getByRole('region', { name: 'Puertos de montaña' });
  await expect(roadPasses).toContainText('Puerto de Altube');
  await expect(roadPasses).toContainText('Abierto');
});
