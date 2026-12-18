import { expect, test } from '@playwright/test';
import { expectAccessible } from './support';

// The test feeds' Euskalmet: snow in both zones of Bizkaia today, nothing in the other four, and a
// gale at sea, which no road meets.
test('the home page gives Euskalmet’s warning once for the province, with its words folded under it', async ({
  page,
}) => {
  await page.goto('/es/');
  const weather = page.getByRole('group', { name: 'Avisos meteorológicos' });

  // Issued for the coast and for the interior with the same words: one card, for Bizkaia.
  const cards = weather.getByRole('listitem');
  await expect(cards).toHaveCount(1);
  await expect(cards).toContainText('Nieve');
  await expect(cards).toContainText('Aviso amarillo');
  await expect(cards).toContainText('Bizkaia · Hoy, 06–18 h');
  await expect(weather).not.toContainText('Galerna');

  const words = cards.getByText('La cota de nieve bajará hasta los 600 m.');
  await expect(words).toBeHidden();
  await cards.getByText('Ver el aviso de Euskalmet').click();
  await expect(words).toBeVisible();
  await expect(words).toHaveAttribute('lang', 'es');
  await expectAccessible(page);
});

test('a province’s page gives its own warnings, and the passes page them all', async ({ page }) => {
  await page.goto('/es/provincia/bizkaia');
  const inBizkaia = page.getByRole('region', { name: 'Avisos meteorológicos' });
  await expect(inBizkaia.getByRole('listitem')).toHaveCount(1);
  await expect(inBizkaia).toContainText('Bizkaia · Hoy, 06–18 h');
  // Not folded here: the warnings are a section of the page, not what comes before the map.
  await expect(inBizkaia).toContainText(
    'Aviso Amarillo por nieve desde las 06 hasta las 18 hora local. La cota de nieve bajará hasta los 600 m.',
  );
  await expectAccessible(page);

  await page.goto('/es/provincia/gipuzkoa');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tráfico en Gipuzkoa');
  await expect(page.getByRole('region', { name: 'Ahora' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Avisos meteorológicos' })).toHaveCount(0);

  await page.goto('/es/puertos');
  await expect(page.getByRole('region', { name: 'Avisos meteorológicos' })).toContainText(
    'Bizkaia · Hoy, 06–18 h',
  );
});

test('the warning is Euskalmet’s Basque one on the Basque pages', async ({ page }) => {
  await page.goto('/eu/lurraldea/bizkaia');
  const weather = page.getByRole('region', { name: 'Eguraldi-abisuak' });
  const words = weather.getByText('Abisu Horia elurragatik 06etatik 18etara ordu lokala.');
  await expect(words).toBeVisible();
  await expect(words).toHaveAttribute('lang', 'eu');
});
