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
  { path: '/es/localidad/orozko', lang: 'es', heading: 'Tráfico en Orozko' },
  { path: '/eu/herria/zalla', lang: 'eu', heading: 'Zalla: trafikoa' },
  { path: '/es/provincia/bizkaia', lang: 'es', heading: 'Tráfico en Bizkaia' },
  { path: '/eu/lurraldea/gipuzkoa', lang: 'eu', heading: 'Gipuzkoa: trafikoa' },
  { path: '/en/province/araba-alava', lang: 'en', heading: 'Traffic in Álava' },
  { path: '/es/cerca', lang: 'es', heading: 'Cerca de ti' },
  { path: '/eu/inguruan', lang: 'eu', heading: 'Zure inguruan' },
  { path: '/es/trayecto', lang: 'es', heading: 'Tu trayecto' },
  { path: '/eu/ibilbidea', lang: 'eu', heading: 'Zure ibilbidea' },
  { path: '/en/trip', lang: 'en', heading: 'Your trip' },
  { path: '/es/puertos', lang: 'es', heading: 'Puertos de montaña' },
  { path: '/eu/mendateak', lang: 'eu', heading: 'Mendateak' },
  { path: '/en/mountain-passes', lang: 'en', heading: 'Mountain passes' },
  { path: '/es/datos', lang: 'es', heading: 'Datos' },
  { path: '/es/acerca', lang: 'es', heading: 'Acerca de Bidean' },
  { path: '/es/accesibilidad', lang: 'es', heading: 'Accesibilidad' },
  { path: '/eu/irisgarritasuna', lang: 'eu', heading: 'Irisgarritasuna' },
  { path: '/en/accessibility', lang: 'en', heading: 'Accessibility' },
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

test('the installed app holds the three languages, and opens in the one it was installed in', async ({
  request,
  baseURL,
}) => {
  // Each language has its own copy of the manifest. A phone shows what is outside an installed
  // app's scope in a browser laid over the app: with a scope of one language, that is what the
  // language menu did.
  const langs = ['es', 'eu', 'en'];
  for (const lang of langs) {
    const address = new URL(`/${lang}/manifest.webmanifest`, baseURL);
    const manifest = await (await request.get(address.href)).json();
    expect(new URL(manifest.start_url, address).pathname).toBe(`/${lang}/`);
    const scope = new URL(manifest.scope, address).pathname;
    for (const other of langs) {
      expect(`/${other}/`.startsWith(scope), `${lang}'s app holds /${other}/`).toBe(true);
    }
  }
});

test("an address without a language opens the page in the browser's language", async ({
  request,
}) => {
  // A shared or typed address with no /es, /eu or /en: the same page, named in the visitor's language.
  const basque = await request.get('/carretera/ap-68?from=link', {
    headers: { 'Accept-Language': 'eu-ES,eu;q=0.9,es;q=0.8' },
    maxRedirects: 0,
  });
  expect(basque.status()).toBe(302);
  expect(basque.headers()['location']).toBe('/eu/errepidea/ap-68?from=link');

  // A language the site is not in gets the Spanish page.
  const other = await request.get('/road/ap-68', { headers: { 'Accept-Language': 'fr-FR' } });
  expect(other.url()).toMatch(/\/es\/carretera\/ap-68$/);
  expect(await other.text()).toContain('lang="es"');
});

test('the home page sends a visitor to the road they look for', async ({ page }) => {
  await page.goto('/es/');
  const search = page.getByRole('search').getByRole('combobox');
  await search.fill('ap68');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/es\/carretera\/ap-68$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Estado de la AP-68 ahora');
});

test('the home page sends a visitor to the town they look for, and a road to its towns', async ({
  page,
}) => {
  await page.goto('/es/');
  const search = page.getByRole('search').getByRole('combobox');
  await search.fill('oroz');
  await expect(page.getByRole('option').first()).toContainText('Orozko');
  await expect(page.getByRole('option').first()).toContainText('Localidad');
  await search.fill('orozko');
  await search.press('Enter');
  await expect(page).toHaveURL(/\/es\/localidad\/orozko$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tráfico en Orozko');

  // And the other way: the AP-68 ends in Zambrana, a town with a page, and names it with a link.
  // Its other end, Basauri, is not among the towns of this stack: a name without one.
  await page.goto('/es/carretera/ap-68');
  const towns = page.locator('.towns');
  await expect(towns).toContainText('Basauri · Zambrana');
  await expect(towns.getByRole('link')).toHaveCount(1);
  await towns.getByRole('link', { name: 'Zambrana' }).click();
  await expect(page).toHaveURL(/\/es\/localidad\/zambrana$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tráfico en Zambrana');
  await expect(page.locator('.status')).toContainText('Sin incidencias en vigor');
});

test("a town's page shows what is within its limits: incidents, roads and the map", async ({
  page,
}) => {
  await page.goto('/es/localidad/orozko');
  // The works on the AP-68 run through Orozko, as the fixture places them.
  const now = page.getByRole('region', { name: 'Ahora' });
  await expect(now.getByRole('listitem').filter({ hasText: 'Obras' })).toContainText('AP-68');
  await expect(page.locator('.status')).toContainText('1 incidencia en vigor');
  const roads = page.getByRole('region', { name: 'Carreteras' });
  await expect(roads.getByRole('link', { name: /AP-68/ })).toContainText('1 incidencia aquí');
  await expect(page.locator('bd-live-map canvas')).toBeVisible();
  // Under the map, the way to how the traffic moves, which no public feed says: Google Maps over
  // the town, with its traffic layer, in another tab.
  const traffic = page.getByRole('link', { name: /Ver el tráfico en Google Maps/ });
  await expect(traffic).toHaveAttribute(
    'href',
    /^https:\/\/www\.google\.com\/maps\/@\?api=1&map_action=map&center=43\.\d+%2C-2\.\d+&zoom=\d+&layer=traffic$/,
  );
  await expect(traffic).toHaveAttribute('target', '_blank');
  await expect(traffic).toHaveAttribute('rel', 'noopener');
  await expectAccessible(page);

  // A road's page and a province's lead there too, each over its own ground.
  for (const path of ['/es/carretera/ap-68', '/es/provincia/bizkaia']) {
    await page.goto(path);
    await expect(page.getByRole('link', { name: /Ver el tráfico en Google Maps/ })).toHaveAttribute(
      'href',
      /layer=traffic$/,
    );
  }

  // Zuia is the next town along the road: its page has the accident, and not Orozko's works.
  await page.goto('/es/localidad/zuia');
  const there = page.getByRole('region', { name: 'Ahora' });
  await expect(there.getByRole('listitem')).toHaveCount(1);
  await expect(there.getByRole('listitem')).toContainText('Accidente');
});

test("a province's page shows what is in its towns: incidents, passes, roads and the towns themselves", async ({
  page,
  request,
}) => {
  await page.goto('/es/');
  await page
    .getByRole('navigation', { name: 'Por provincia' })
    .getByRole('link', { name: /Bizkaia/ })
    .click();
  await expect(page).toHaveURL('/es/provincia/bizkaia');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tráfico en Bizkaia');
  // The works on the AP-68 run through Orozko, a town of Bizkaia.
  const now = page.getByRole('region', { name: 'Ahora' });
  await expect(now.getByRole('listitem').filter({ hasText: 'AP-68' }).first()).toContainText(
    'Obras',
  );
  // Its passes that ask something, and the way to them on the page of the passes: Altube is Álava's.
  const passes = page.getByRole('region', { name: 'Puertos de montaña' });
  await expect(passes).toContainText('Urkiola');
  await expect(passes).not.toContainText('Altube');
  await expect(passes.getByRole('link', { name: /Puertos de montaña: 2 piden/ })).toHaveAttribute(
    'href',
    '/es/puertos#province-BIZKAIA',
  );
  const towns = page.getByRole('region', { name: 'Localidades' });
  await expect(towns.getByRole('link', { name: /Orozko/ })).toHaveAttribute(
    'href',
    '/es/localidad/orozko',
  );
  await expect(page.locator('bd-live-map canvas')).toBeVisible();

  // A town says which province it is in, and leads to it.
  await page.goto('/es/localidad/zuia');
  await page.getByRole('link', { name: 'Álava' }).click();
  await expect(page).toHaveURL('/es/provincia/araba-alava');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tráfico en Álava');

  // Reached under another of its names, it is shown at its own address; there is no fourth.
  await page.goto('/eu/lurraldea/alava');
  await expect(page).toHaveURL('/eu/lurraldea/araba-alava');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Araba: trafikoa');
  expect((await request.get('/es/provincia/navarra')).status()).toBe(404);
});

test('a town reached by a shorter name is shown at its own address, in each language', async ({
  page,
  request,
}) => {
  await page.goto('/eu/herria/donostia');
  await expect(page).toHaveURL(/\/eu\/herria\/donostia-san-sebastian$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(
    'Donostia/San Sebastián: trafikoa',
  );
  // The other languages' links say the same town, under each language's word for it.
  await expect(page.locator('link[rel="alternate"][hreflang="en"]')).toHaveAttribute(
    'href',
    /\/en\/town\/donostia-san-sebastian$/,
  );
  expect((await request.get('/es/localidad/atlantis')).status()).toBe(404);
  await page.goto('/es/localidad/atlantis');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('No conocemos esa localidad');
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

  // Escape closes it wherever the focus is: after a click Safari has left it on no button.
  await page.keyboard.press('Escape');
  await expect(legend).toBeHidden();
});

test("a road's page says what its durations measure on demand", async ({ page }) => {
  await page.goto('/es/carretera/gi-20');
  // Once the map is there the page answers to a press: one made sooner is lost.
  await expect(page.locator('bd-live-map canvas')).toBeVisible();
  // The road's history is drawn only when the page is scrolled to it.
  await page.locator('.history-placeholder, bd-road-history').scrollIntoViewIfNeeded();
  const history = page.locator('bd-road-history');
  await expect(history.getByText('Cargando…')).toHaveCount(0);
  await expect(history.getByRole('heading', { name: 'Cuánto suelen durar' })).toBeVisible();
  const toggle = history.getByRole('button', { name: 'Cómo se mide' });
  const help = history.getByText('Es el tiempo que cada incidencia sigue publicada');
  await expect(help).toBeHidden();

  await toggle.click();
  await expect(help).toBeVisible();
  await expect(toggle).toHaveAttribute('aria-expanded', 'true');
  await expectAccessible(page);

  // Escape closes it wherever the focus is: after a click Safari has left it on no button.
  await page.keyboard.press('Escape');
  await expect(help).toBeHidden();
});

test('the map opens full screen and back, its buttons and credits with it', async ({ page }) => {
  await page.goto('/es/');
  await page.waitForLoadState('networkidle');
  // An iPhone has no full screen for a part of a page: what it gets instead is the test after this.
  test.skip(
    await page.evaluate(() => !document.fullscreenEnabled),
    'This browser has no full screen',
  );
  const map = page.locator('bd-live-map');

  await map.getByRole('button', { name: 'Ver el mapa a pantalla completa' }).click();
  await expect
    .poll(() => page.evaluate(() => document.fullscreenElement?.localName))
    .toBe('bd-live-map');
  await expect(map.getByRole('button', { name: 'Leyenda' })).toBeVisible();
  await expect(map.getByRole('link', { name: 'OpenStreetMap' })).toBeVisible();

  await map.getByRole('button', { name: 'Salir de la pantalla completa' }).click();
  await expect.poll(() => page.evaluate(() => document.fullscreenElement)).toBeNull();
});

test("where the browser has no full screen, an iPhone's, the map is laid over the page and leaves it", async ({
  page,
}) => {
  await page.addInitScript(() => {
    for (const key of ['fullscreenEnabled', 'webkitFullscreenEnabled']) {
      Object.defineProperty(Document.prototype, key, { get: () => false, configurable: true });
    }
  });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/es/');
  await page.waitForLoadState('networkidle');
  const map = page.locator('bd-live-map');

  await map.getByRole('button', { name: 'Ver el mapa a pantalla completa' }).click();
  await expect(map).toHaveClass(/maplibregl-pseudo-fullscreen/);
  expect(await map.boundingBox()).toEqual({ x: 0, y: 0, width: 390, height: 844 });

  await map.getByRole('button', { name: 'Salir de la pantalla completa' }).click();
  await expect(map).not.toHaveClass(/maplibregl-pseudo-fullscreen/);
});

test('the map shows an aerial view on demand, and says whose picture it is', async ({ page }) => {
  // Stand-ins for the two picture services, a blank tile each: what is tested is that Bidean asks
  // them and is let to (the Content-Security-Policy stops a request before it leaves the page), not
  // their servers.
  const asked = new Set<string>();
  const blank = Buffer.from(
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
    'base64',
  );
  for (const host of ['www.ign.es', 'www.geo.euskadi.eus']) {
    await page.route(`https://${host}/**`, (route) => {
      asked.add(host);
      return route.fulfill({
        contentType: 'image/png',
        headers: { 'access-control-allow-origin': '*' },
        body: blank,
      });
    });
  }
  await page.goto('/es/');
  await page.waitForLoadState('networkidle');
  const map = page.locator('bd-live-map');
  const photo = map.getByRole('button', { name: 'Vista aérea' });
  const satellite = map.getByRole('link', { name: 'Instituto Geográfico Nacional' });
  const aerial = map.getByRole('link', { name: 'geoEuskadi' });

  // Off as the map opens: no picture is asked for, and none is named.
  await expect(photo).toHaveAttribute('aria-pressed', 'false');
  await expect(satellite).toBeHidden();
  expect([...asked]).toEqual([]);

  // The whole region is seen from afar: the satellite's picture, under the same marks and buttons.
  await photo.click();
  await expect(photo).toHaveAttribute('aria-pressed', 'true');
  await expect(satellite).toBeVisible();
  await expect(aerial).toBeHidden();
  await expect.poll(() => [...asked]).toEqual(['www.ign.es']);
  await expect(map.getByRole('link', { name: 'OpenStreetMap' })).toBeVisible();
  await expectAccessible(page);

  // Closer in, the Basque Government's photo takes its place, and its credit with it. As many steps
  // as the map needs: a phone's opens farther out, and a step taken during another goes less far.
  await expect(async () => {
    await map.getByRole('button', { name: 'Acercar' }).click();
    await expect(aerial).toBeVisible({ timeout: 1_000 });
  }).toPass();
  await expect(satellite).toBeHidden();
  await expect.poll(() => [...asked]).toContain('www.geo.euskadi.eus');

  await photo.click();
  await expect(photo).toHaveAttribute('aria-pressed', 'false');
  await expect(aerial).toBeHidden();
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

test('Back puts a page where it was left, once what it asks for again has come', async ({
  page,
}) => {
  // A screen short enough for the test feeds' few incidents to fill several of them.
  await page.setViewportSize({ width: 390, height: 480 });
  await page.goto('/es/provincia/bizkaia');
  await page.waitForLoadState('networkidle');
  // The last of its towns, at the foot of the page.
  const town = page.getByRole('region', { name: 'Localidades' }).getByRole('link').last();
  const place = async () => (await town.boundingBox())?.y ?? NaN;
  await town.scrollIntoViewIfNeeded();
  const left = await page.evaluate(() => window.scrollY);
  const seenAt = await place();
  await town.click();
  await expect(page).toHaveURL(/\/es\/localidad\//);

  // On the way back the page asks for everything again, and until it comes is too short to be
  // where it was left: a second on a phone with little coverage, held here for as long as it takes
  // to see it.
  let release = (): void => {};
  const held = new Promise<void>((done) => (release = done));
  await page.route('**/api/v1/**', async (route) => {
    await held;
    await route.continue();
  });
  await page.goBack();
  await expect(page).toHaveURL('/es/provincia/bizkaia');
  await expect(page.locator('main .skeleton').first()).toBeAttached();
  const room = await page.evaluate(
    () => document.documentElement.scrollHeight - window.innerHeight,
  );
  expect(room).toBeLessThan(left);

  release();
  await expect(town).toBeVisible();
  await expect.poll(async () => Math.abs((await place()) - seenAt)).toBeLessThan(2);
});

test('pages fit phones as narrow as 320 px, without scrolling sideways', async ({ page }) => {
  for (const width of [320, 360, 390]) {
    await page.setViewportSize({ width, height: 740 });
    for (const path of [
      '/es/',
      '/es/carretera/ap-68',
      '/es/carreteras',
      '/es/cerca',
      '/es/localidad/donostia-san-sebastian',
      '/es/provincia/bizkaia',
      '/es/puertos',
      '/es/datos',
      '/es/acerca',
      '/es/accesibilidad',
    ]) {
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
    'Una cámara más no se muestra: lleva más de un día sin imagen.',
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
  expect(xml).toContain('/es/localidad/orozko</loc>');
  expect(xml).toContain('/en/town/donostia-san-sebastian</loc>');
  expect(xml).toContain('/es/provincia/araba-alava</loc>');
  expect(xml).toContain('/eu/mendateak</loc>');
  expect(xml).toContain('/es/trayecto</loc>');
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
