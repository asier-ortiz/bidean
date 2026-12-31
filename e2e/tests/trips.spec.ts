import { expect, test } from '@playwright/test';
import { expectAccessible } from './support';

// The roads of a drive between two places, on the page that asks for them and as the API tells
// them. WireMock plays the routing engine here, and answers any drive with one recorded from it:
// Vitoria-Gasteiz to Amurrio, along the N-622, the AP-68 and the A-624
// (infra/wiremock/__files/router). Of the three, this stack has a page for the last two.

test('a drive between two places shows its roads, and following it shows them where roads are followed', async ({
  page,
  isMobile,
}) => {
  await page.goto('/es/trayecto');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tu trayecto');
  await page.waitForLoadState('networkidle');
  await expectAccessible(page);
  // With no drive yet the page is the two boxes, as far from one edge of the screen as from the
  // other: sent to a column of its own by a layout that named none, it once stood 48 px to the right.
  const box = await page
    .getByRole('combobox', { name: 'Desde' })
    .locator('xpath=ancestor::bd-place-picker')
    .boundingBox();
  const other = await page
    .getByRole('combobox', { name: 'Hasta' })
    .locator('xpath=ancestor::bd-place-picker')
    .boundingBox();
  const screen = page.viewportSize()?.width ?? 0;
  const left = Math.min(box?.x ?? 0, other?.x ?? 0);
  const right =
    screen - Math.max((box?.x ?? 0) + (box?.width ?? 0), (other?.x ?? 0) + (other?.width ?? 0));
  expect(Math.abs(left - right)).toBeLessThanOrEqual(1);

  // A place is found as it is typed, and chosen from the list.
  await page.getByRole('combobox', { name: 'Desde' }).fill('vitoria');
  await page.getByRole('option', { name: 'Vitoria-Gasteiz' }).click();
  await page.getByRole('combobox', { name: 'Hasta' }).fill('amur');
  await page.getByRole('option', { name: 'Amurrio' }).click();

  // The address keeps the two places: the drive can be kept, or sent to somebody.
  await expect(page).toHaveURL(/\/es\/trayecto\?from=vitoria-gasteiz&to=amurrio$/);
  const roads = page.getByRole('region', { name: 'Carreteras de tu trayecto' });
  await expect(roads).toContainText('42,4 km');
  await expect(roads).toContainText('con peaje');
  const rows = roads.getByRole('listitem');
  await expect(rows).toHaveCount(2);
  // Each road with the kilometres that are driven of it, and the way.
  await expect(rows.nth(0)).toContainText('AP-68');
  await expect(rows.nth(0)).toContainText('km 29,7–35,9');
  await expect(rows.nth(0)).toContainText('Hacia Basauri');
  await expect(rows.nth(1)).toContainText('A-624');
  await expect(rows.nth(1)).toContainText('km 30,6–41,6');
  // And the road of the drive that this stack has nothing about, with what is driven of it.
  await expect(roads).toContainText(
    'De ellos, 19,8 km por la N-622, de la que Bidean no tiene datos.',
  );
  await expect(page.locator('bd-live-map canvas')).toBeVisible();
  await page.waitForLoadState('networkidle');
  await expectAccessible(page);

  // The button that follows the drive is at hand on a phone before the list is reached: held at
  // the foot of the screen, where the map and the list would leave it a screen and a half down.
  const follow = page.getByRole('button', { name: 'Seguir este trayecto' });
  if (isMobile) {
    await expect(follow).toBeInViewport();
  }

  // One road is left out, and the rest followed at once.
  await roads.getByRole('checkbox', { name: /A-624/ }).uncheck();
  await follow.click();
  await expect(page.getByText('Sigues 1 carretera de tu trayecto')).toBeVisible();
  await expect(rows.nth(0)).toContainText('Ya la sigues');

  // The home page lists it with its stretch, and tells of what is in force on it.
  const drawn = page.waitForResponse((response) => response.url().includes('/api/v1/roads/traces'));
  await page.goto('/es/');
  const mine = page.getByRole('region', { name: 'Tus carreteras' });
  await expect(mine.getByRole('link', { name: /AP-68/ })).toContainText('km 29,7–35,9');
  await expect(mine.getByRole('link', { name: /A-624/ })).toHaveCount(0);
  // And its map draws that stretch of the road alone: the rest of it is not what is followed. Six
  // kilometres of the road's hundred and fifty, both carriageways counted.
  const lines = await drawn;
  expect(new URL(lines.url()).searchParams.getAll('roads')).toEqual(['AP-68:29.7-35.9']);
  const [line] = (await lines.json()) as {
    code: string;
    from: number | null;
    to: number | null;
    trace: { coordinates: number[][][] };
  }[];
  expect(line).toMatchObject({ code: 'AP-68', from: 29.7, to: 35.9 });
  const latitudes = line.trace.coordinates.flat().map(([, latitude]) => latitude);
  expect(Math.max(...latitudes) - Math.min(...latitudes)).toBeLessThan(0.08);

  // The road's own page says the stretch too, and lets go of it for the whole road.
  await page.goto('/es/carretera/ap-68');
  const following = page.getByRole('button', { name: /Siguiendo/ });
  await expect(following).toContainText('km 29,7–35,9');
  await following.click();
  await expectAccessible(page);
  await page.getByRole('button', { name: 'Seguir toda la carretera' }).click();
  await expect(page.getByText('Sigues toda la AP-68')).toBeVisible();
  await expect(page.getByRole('button', { name: /Siguiendo/ })).not.toContainText('km');
});

test('a road followed along less than a drive needs is widened by following the drive', async ({
  page,
}) => {
  // Three kilometres of the AP-68, as an earlier drive may have left it; kept as it is once changed.
  await page.addInitScript(() => {
    if (!localStorage.getItem('bidean.roads')) {
      localStorage.setItem(
        'bidean.roads',
        JSON.stringify({
          version: 3,
          roads: [{ road: 'AP-68', way: 'DECREASING', from: 31, to: 34 }],
        }),
      );
    }
  });
  await page.goto('/es/trayecto?from=vitoria-gasteiz&to=amurrio');
  const roads = page.getByRole('region', { name: 'Carreteras de tu trayecto' });
  const rows = roads.getByRole('listitem');
  await expect(rows.nth(0)).toContainText('km 29,7–35,9');
  await expect(rows.nth(0)).toContainText('Sigues solo una parte: se ampliará');
  await page.waitForLoadState('networkidle');
  await expectAccessible(page);

  await page.getByRole('button', { name: 'Seguir este trayecto' }).click();
  await expect(page.getByText('Sigues 2 carreteras de tu trayecto')).toBeVisible();
  await expect(rows.nth(0)).toContainText('Ya la sigues');

  // What was followed of it is all there, and what the drive adds.
  await page.goto('/es/');
  const mine = page.getByRole('region', { name: 'Tus carreteras' });
  await expect(mine.getByRole('link', { name: /AP-68/ })).toContainText('km 29,7–35,9');
});

test('a drive is worked out from its address, in each language, and the home page leads to the page', async ({
  page,
}) => {
  await page.goto('/es/');
  await page.getByRole('link', { name: 'Tu trayecto', exact: true }).click();
  await expect(page).toHaveURL(/\/es\/trayecto$/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Tu trayecto');

  await page.goto('/eu/ibilbidea?from=vitoria-gasteiz&to=amurrio&tolls=avoid');
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Zure ibilbidea');
  await expect(page.getByRole('combobox', { name: 'Nondik' })).toHaveValue('Vitoria-Gasteiz');
  await expect(page.getByRole('combobox', { name: 'Nora' })).toHaveValue('Amurrio');
  await expect(page.getByRole('checkbox', { name: 'Bidesaririk gabe' })).toBeChecked();
  const roads = page.getByRole('region', { name: 'Zure ibilbideko errepideak' });
  await expect(roads.getByRole('listitem')).toHaveCount(2);
  await expect(page.getByRole('button', { name: 'Jarraitu ibilbide honi' })).toBeEnabled();
  await page.waitForLoadState('networkidle');
  await expectAccessible(page);

  // The same place twice is no drive, and is not asked for.
  await page.goto('/en/trip?from=amurrio&to=amurrio');
  await expect(
    page.getByRole('status').filter({ hasText: 'Choose two different places.' }),
  ).toBeVisible();
});

test('a drive may start at a district of a city, named with the city it is part of', async ({
  page,
}) => {
  await page.goto('/es/trayecto');
  await page.getByRole('combobox', { name: 'Desde' }).fill('gro');
  // Told from any other place of its name as a hamlet is: by its municipality and its province.
  await page.getByRole('option', { name: /^Gros\s+Donostia\/San Sebastián, Gipuzkoa$/ }).click();
  await page.getByRole('combobox', { name: 'Hasta' }).fill('amur');
  await page.getByRole('option', { name: 'Amurrio' }).click();

  await expect(page).toHaveURL(/\/es\/trayecto\?from=gros&to=amurrio$/);
  const roads = page.getByRole('region', { name: 'Carreteras de tu trayecto' });
  await expect(roads.getByRole('listitem')).toHaveCount(2);
  await expectAccessible(page);

  // A place is found by whatever it is called, and shown with the name that found it: Altza is
  // Alza in Spanish.
  await page.getByRole('combobox', { name: 'Desde' }).fill('alza');
  await expect(
    page.getByRole('option', {
      name: /^Altza\s+también llamado\s+Alza\s+·?\s*Donostia\/San Sebastián, Gipuzkoa$/,
    }),
  ).toBeVisible();

  // What no place starts with says what can be looked for, districts among it.
  await page.getByRole('combobox', { name: 'Desde' }).fill('zzzz');
  await expect(
    page.getByText('Prueba con el nombre de un pueblo, de un barrio o de una ciudad.'),
  ).toBeVisible();
});

test('a drive may end at a hospital or an industrial estate, each said to be what it is', async ({
  page,
}) => {
  await page.goto('/es/trayecto');
  const to = page.getByRole('combobox', { name: 'Hasta' });
  // Found by its Spanish name, which says what it is: shown under the name it goes by.
  await to.fill('hospital universitario de cru');
  await expect(
    page.getByRole('option', {
      name: /^Gurutzetako Unibertsitate Ospitalea\s+también llamado\s+Hospital Universitario de Cruces\s+·?\s*Barakaldo, Bizkaia$/,
    }),
  ).toBeVisible();

  // Found by the name it goes by, what it is comes before where it is.
  await to.fill('miram');
  await page
    .getByRole('option', {
      name: /^Parque Tecnológico de Miramón\s+Zona industrial\s+·?\s*Donostia\/San Sebastián, Gipuzkoa$/,
    })
    .click();
  await page.getByRole('combobox', { name: 'Desde' }).fill('amur');
  await page.getByRole('option', { name: 'Amurrio' }).click();

  await expect(page).toHaveURL(/\/es\/trayecto\?to=parque-tecnologico-de-miramon&from=amurrio$/);
  const roads = page.getByRole('region', { name: 'Carreteras de tu trayecto' });
  await expect(roads.getByRole('listitem')).toHaveCount(2);
  await expectAccessible(page);
});

test('the API finds the places a name may mean', async ({ request }) => {
  const found = await request.get('/api/v1/places?q=amur');
  expect(found.status()).toBe(200);
  expect(found.headers()['cache-control']).toBe('max-age=3600, public');
  expect((await found.json()).map((place: { slug: string }) => place.slug)).toEqual(['amurrio']);

  // Whatever its case and accents, and by either name of a bilingual one.
  const donostia = await (await request.get('/api/v1/places?q=SEBASTIÁN')).json();
  expect(donostia.map((place: { name: string }) => place.name)).toContain('Donostia/San Sebastián');

  // One place of a name among several is told apart by its municipality.
  const ibarras = await (await request.get('/api/v1/places?q=ibarra')).json();
  expect(ibarras).toContainEqual(
    expect.objectContaining({
      slug: 'ibarra-orozko',
      name: 'Ibarra',
      town: { slug: 'orozko', name: 'Orozko' },
      province: 'BIZKAIA',
    }),
  );
  expect(await (await request.get('/api/v1/places?q=a')).json()).toEqual([]);

  // The districts of a city too, each with the city it is part of.
  const cruces = await (await request.get('/api/v1/places?q=cruces')).json();
  expect(cruces).toEqual([
    expect.objectContaining({
      slug: 'cruces',
      name: 'Cruces',
      kind: 'NEIGHBOURHOOD',
      town: { slug: 'barakaldo', name: 'Barakaldo' },
      province: 'BIZKAIA',
    }),
    // And after the place that goes by the name, the hospital that is called after it in Spanish.
    expect.objectContaining({
      name: 'Gurutzetako Unibertsitate Ospitalea',
      otherNames: ['Hospital Universitario de Cruces'],
      kind: 'HOSPITAL',
    }),
  ]);
  // By another of its names as well, after what goes by the name typed: Gurutzeta is Cruces in
  // Basque, and the hospital is called after it.
  const byOther = await (await request.get('/api/v1/places?q=gurutz')).json();
  expect(byOther).toEqual([
    expect.objectContaining({ name: 'Gurutzetako Unibertsitate Ospitalea', kind: 'HOSPITAL' }),
    expect.objectContaining({ slug: 'cruces', name: 'Cruces', otherNames: ['Gurutzeta'] }),
  ]);
  // What is driven to and not lived in: the hospitals, and a university and industrial land large
  // enough to be a campus and an estate, each with its municipality.
  const hospitals = await (await request.get('/api/v1/places?q=ospitalea')).json();
  expect(hospitals.map((place: { kind: string }) => place.kind)).toEqual([
    'HOSPITAL',
    'HOSPITAL',
    'HOSPITAL',
    'HOSPITAL',
  ]);
  const campus = await (await request.get('/api/v1/places?q=ibaeta')).json();
  expect(campus).toContainEqual(
    expect.objectContaining({
      slug: 'euskal-herriko-unibertsitatea-ibaeta-campusa',
      kind: 'CAMPUS',
      town: { slug: 'donostia-san-sebastian', name: 'Donostia/San Sebastián' },
      province: 'GIPUZKOA',
    }),
  );
  const estate = await (await request.get('/api/v1/places?q=poligono 27')).json();
  expect(estate).toEqual([
    expect.objectContaining({ name: '27 industrialdea', kind: 'INDUSTRIAL' }),
  ]);
  // Listed after the villages and before the hamlets that start alike.
  const alike = await (await request.get('/api/v1/places?q=alt')).json();
  const kinds = alike.map((place: { kind: string }) => place.kind);
  expect(alike.map((place: { name: string }) => place.name)).toContain('Altza');
  expect(kinds.indexOf('SUBURB')).toBeGreaterThan(kinds.lastIndexOf('VILLAGE'));
  expect(kinds.indexOf('SUBURB')).toBeLessThan(kinds.indexOf('HAMLET'));
});

test('the API tells the roads of a drive between two places, with their kilometres and way', async ({
  request,
}) => {
  const answer = await request.get('/api/v1/trips?from=vitoria-gasteiz&to=amurrio');
  expect(answer.status()).toBe(200);
  const trip = await answer.json();
  expect(trip.from.name).toBe('Vitoria-Gasteiz');
  expect(trip.to.name).toBe('Amurrio');
  expect(trip.mapDate).toBe('2026-12-26');
  expect(trip.routes).toHaveLength(1);

  const [route] = trip.routes;
  expect(route.km).toBe(42.4);
  expect(route.tolls).toBe(true);
  // Of the drive's three roads, the two this stack has a page for: nothing here is on the N-622.
  expect(route.stretches.map((stretch: { road: string }) => stretch.road)).toEqual([
    'AP-68',
    'A-624',
  ]);
  // Each with the kilometre points it is joined and left at, from the official posts: towards
  // Bilbao the AP-68's kilometres go down, and towards Amurrio the A-624's go up.
  const [ap68, a624] = route.stretches;
  expect(ap68.direction).toBe('DECREASING');
  expect(ap68.from).toBeCloseTo(35.9, 0);
  expect(ap68.to).toBeCloseTo(29.7, 0);
  expect(ap68.km).toBe(6);
  expect(a624.direction).toBe('INCREASING');
  expect(a624.from).toBeCloseTo(30.6, 0);
  expect(a624.to).toBeCloseTo(41.6, 0);
  // The road with no page is named with what is driven of it, and the rest of the drive comes as
  // a line of its own: out of Vitoria-Gasteiz along the N-622, and what lies between the roads told.
  expect(route.otherRoads).toEqual([{ road: 'N-622', km: 19.8 }]);
  expect(route.otherLine.type).toBe('MultiLineString');
  expect(route.otherLine.coordinates.length).toBeGreaterThanOrEqual(2);
  const [lon, lat] = route.otherLine.coordinates[0][0];
  expect(lon).toBeCloseTo(-2.6726, 2);
  expect(lat).toBeCloseTo(42.8465, 2);
});

test('the API takes places for a drive, never a point, and two of them', async ({ request }) => {
  const unknown = await request.get('/api/v1/trips?from=nowhere&to=amurrio');
  expect(unknown.status()).toBe(404);
  expect((await unknown.json()).title).toBe('Place not found');
  expect((await request.get('/api/v1/trips?from=-2.6727,42.8467&to=amurrio')).status()).toBe(404);
  expect((await request.get('/api/v1/trips?from=amurrio&to=amurrio')).status()).toBe(400);
  expect((await request.get('/api/v1/trips?from=amurrio')).status()).toBe(400);
});
