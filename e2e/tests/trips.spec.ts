import { expect, test } from '@playwright/test';

// The roads of a drive between two places, as the API tells them. WireMock plays the routing engine
// here, and answers any drive with one recorded from it: Vitoria-Gasteiz to Amurrio, along the
// N-622, the AP-68 and the A-624 (infra/wiremock/__files/router).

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
  expect(route.stretches.map((stretch: { road: string }) => stretch.road)).toEqual(['AP-68', 'A-624']);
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
});

test('the API takes places for a drive, never a point, and two of them', async ({ request }) => {
  const unknown = await request.get('/api/v1/trips?from=nowhere&to=amurrio');
  expect(unknown.status()).toBe(404);
  expect((await unknown.json()).title).toBe('Place not found');
  expect((await request.get('/api/v1/trips?from=-2.6727,42.8467&to=amurrio')).status()).toBe(404);
  expect((await request.get('/api/v1/trips?from=amurrio&to=amurrio')).status()).toBe(400);
  expect((await request.get('/api/v1/trips?from=amurrio')).status()).toBe(400);
});
