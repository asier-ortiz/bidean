import { expect, test } from '@playwright/test';
import { consoleErrors, expectAccessible } from './support';

/** Every public page, rendered on the server, hydrated, and accessible. */
const pages = [
  { path: '/es/', lang: 'es', heading: /Las carreteras vascas/ },
  { path: '/eu/', lang: 'eu', heading: /Euskal errepideak/ },
  { path: '/en/', lang: 'en', heading: /Basque roads/ },
  { path: '/es/carretera/ap-68', lang: 'es', heading: 'Estado de la AP-68 ahora' },
  { path: '/en/road/gi-20', lang: 'en', heading: /GI-20/ },
  { path: '/es/carreteras', lang: 'es', heading: 'Todas las carreteras' },
  { path: '/es/cerca', lang: 'es', heading: 'Cerca de ti' },
  { path: '/eu/inguruan', lang: 'eu', heading: 'Zure inguruan' },
  { path: '/es/datos', lang: 'es', heading: 'Datos' },
  { path: '/es/acerca', lang: 'es', heading: 'Acerca de Bidean' },
];

for (const { path, lang, heading } of pages) {
  test(`${path} renders, hydrates and passes axe`, async ({ page, request }) => {
    // Rendered on the server: the heading is in the HTML before any script runs.
    const html = await (await request.get(path)).text();
    expect(html).toContain(`lang="${lang}"`);
    expect(html).toContain('<link rel="canonical"');

    const errors = consoleErrors(page);
    await page.goto(path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(heading);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await page.waitForLoadState('networkidle');
    await expectAccessible(page);
    expect(errors).toEqual([]);
  });
}

test('the language menu leads to the same page in another language', async ({ page, request }) => {
  // The server runs the three languages' builds in one process: the one that rendered last must
  // not leak into the next page, rendered in another language.
  await request.get('/en/road/ap-68');
  const html = await (await request.get('/es/carretera/ap-68')).text();
  expect(html).toMatch(/<link rel="canonical" href="[^"]*\/es\/carretera\/ap-68"/);
  expect(html).toMatch(/<a [^>]*aria-current="true"[^>]*>\s*Castellano/);

  await page.goto('/es/carretera/ap-68');
  await page.getByRole('button', { name: /Idioma/ }).click();
  await page.getByRole('link', { name: 'Euskara' }).click();
  await expect(page).toHaveURL(/\/eu\/errepidea\/ap-68$/);
  await expect(page.locator('html')).toHaveAttribute('lang', 'eu');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/AP-68/);
});

test('the home page sends a visitor to the road they look for', async ({ page }) => {
  await page.goto('/es/');
  const search = page.getByRole('search').getByRole('combobox');
  await search.fill('ap68');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/es\/carretera\/ap-68$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Estado de la AP-68 ahora');
});

test('an incident on the home page opens on its road, shown in place', async ({ page }) => {
  await page.goto('/es/');
  const notable = page.getByRole('region', { name: 'Lo importante' });
  // The whole card is the link; its name says what and where.
  await notable.getByRole('link', { name: /Accidente.*AP-68.*km 30/ }).click();
  await expect(page).toHaveURL(/\/es\/carretera\/ap-68#incident-GUID_823563$/);

  const now = page.getByRole('region', { name: 'Ahora' });
  const focused = now.getByRole('link', { name: /Accidente/ });
  await expect(focused).toHaveAttribute('aria-current', 'true');
  await expect(focused).toBeInViewport();
  await expectAccessible(page);
});

test('a road is drawn along its course and named after its ends, from OpenStreetMap', async ({
  request,
}) => {
  // The course comes from the stubbed Overpass API, imported in the background as the backend starts.
  await expect
    .poll(async () => (await (await request.get('/api/v1/roads/ap-68')).json()).traceSource, {
      timeout: 30_000,
    })
    .toBe('OPENSTREETMAP');
  // The GI-20 has no history: it is named after the places at the ends of its course.
  const gi20 = await (await request.get('/api/v1/roads/gi-20')).json();
  expect(gi20.towns).toHaveLength(2);
});

test('the map explains its marks on demand', async ({ page }) => {
  await page.goto('/es/');
  await page.waitForLoadState('networkidle');
  const map = page.locator('bd-live-map');
  const toggle = map.getByRole('button', { name: 'Leyenda' });
  const legend = map.getByRole('list', { name: 'Leyenda del mapa' });
  await expect(legend).toBeHidden();

  await toggle.click();
  await expect(legend).toBeVisible();
  await expect(legend).toContainText('Accidentes');
  await expect(legend).toContainText('Tramo afectado');
  await expectAccessible(page);

  await toggle.press('Escape');
  await expect(legend).toBeHidden();
});

test('the list of all roads leads to each road and back, as it was left', async ({ page }) => {
  await page.goto('/es/carreteras');
  const filter = page.getByRole('searchbox', { name: 'Filtrar por código o localidad' });
  await filter.fill('ap68');
  await page.getByRole('link', { name: /AP-68/ }).click();
  await expect(page).toHaveURL(/\/es\/carretera\/ap-68$/);

  // Back brings the list back as it was left; a link opens it as new.
  await page.goBack();
  await expect(filter).toHaveValue('ap68');
  await expect(page.getByRole('link', { name: /AP-68/ })).toBeVisible();

  await page.getByRole('link', { name: /AP-68/ }).click();
  await page.getByRole('link', { name: 'Todas las carreteras' }).click();
  await expect(page).toHaveURL(/\/es\/carreteras$/);
  await expect(filter).toHaveValue('');
});

test('pages fit phones as narrow as 320 px, without scrolling sideways', async ({ page }) => {
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 740 });
    for (const path of ['/es/', '/es/carretera/ap-68', '/es/carreteras', '/es/cerca']) {
      await page.goto(path);
      await page.waitForLoadState('networkidle');
      const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth);
      expect(scrollWidth, `${path} at ${width} px`).toBe(width);
    }
  }
});

test('a road page shows its cameras, how old each snapshot is, and none that has stopped', async ({
  page,
  request,
}) => {
  // The API asks the publishers when each snapshot was taken, right after reading the cameras.
  await expect
    .poll(async () => {
      const cameras = await (await request.get('/api/v1/cameras?road=GI-20')).json();
      return cameras.features.every(
        (camera: { properties: { imageAt: string | null } }) => camera.properties.imageAt !== null,
      );
    })
    .toBe(true);

  await page.goto('/es/carretera/gi-20');
  const cameras = page.getByRole('region', { name: /^Cámaras/ });
  // Each snapshot sits in a button named after its camera, so the image itself has no alt text.
  const loiola = cameras.getByRole('button', { name: /Loiola/ }).first();
  const snapshot = loiola.locator('img');
  await snapshot.scrollIntoViewIfNeeded();
  // It comes through the API's proxy from WireMock, which took it a few minutes ago.
  await expect
    .poll(() => snapshot.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth))
    .toBeGreaterThan(0);
  await expect(loiola).toContainText(/hace \d+ min/);

  // Añorga's latest picture is from 2020: left out, and said so.
  await expect(cameras.getByRole('button', { name: /Añorga/ })).toHaveCount(0);
  await expect(cameras).toContainText(
    'No se muestra una cámara que lleva más de un día sin publicar imágenes.',
  );
});

test('a road page shows a picture when its link is shared, and offers to share it', async ({
  page,
  request,
}) => {
  await page.goto('/es/carretera/ap-68');
  const image = await page.locator('meta[property="og:image"]').getAttribute('content');
  expect(image).toMatch(/\/es\/og-image\.png$/);
  const picture = await request.get(new URL(image!).pathname);
  expect(picture.status()).toBe(200);
  expect(picture.headers()['content-type']).toBe('image/png');
  await expect(page.getByRole('button', { name: 'Compartir' })).toBeVisible();
});

test('search engines find every page through robots.txt and the sitemap', async ({ request }) => {
  const robots = await (await request.get('/robots.txt')).text();
  expect(robots).toContain('Disallow: /api/');
  const sitemapUrl = robots.match(/^Sitemap: (.+)$/m)?.[1];
  expect(sitemapUrl).toMatch(/\/sitemap\.xml$/);

  const sitemap = await request.get(sitemapUrl!);
  expect(sitemap.headers()['content-type']).toContain('application/xml');
  const xml = await sitemap.text();
  expect(xml).toContain('/es/carretera/ap-68</loc>');
  expect(xml).toContain('/eu/errepidea/gi-20</loc>');
  expect(xml).toContain('/en/data</loc>');
});

test('an unknown road answers 404 with a page that says so', async ({ page, request }) => {
  expect((await request.get('/es/carretera/zz-999')).status()).toBe(404);
  await page.goto('/es/carretera/zz-999');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('No tenemos datos de la ZZ-999');
});

test('security headers come with every page', async ({ request }) => {
  const response = await request.get('/es/');
  const headers = response.headers();
  expect(headers['content-security-policy']).toMatch(/script-src 'self' 'nonce-[^']+'/);
  expect(headers['x-content-type-options']).toBe('nosniff');
  expect(headers['x-frame-options']).toBe('DENY');
  expect(headers['permissions-policy']).toContain('camera=()');
  expect(headers['permissions-policy']).toContain('geolocation=(self)');
  expect((await request.get('/actuator/health')).status()).toBe(404);
});
