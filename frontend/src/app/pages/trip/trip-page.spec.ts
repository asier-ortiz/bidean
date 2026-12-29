import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { SwPush } from '@angular/service-worker';
import { provideApiConfiguration } from '../../api/api-configuration';
import { MultiLineStringGeometry, Place, Road, Trip, TripRoute } from '../../api/models';
import { Confirmation, Confirmations } from '../../core/confirmations';
import { FollowedRoads } from '../../core/followed-roads';
import { IncidentStore } from '../../core/incident-store';
import { LiveMap } from '../../map/live-map';
import { TripPage } from './trip-page';

describe('TripPage', () => {
  const vitoria = place('vitoria-gasteiz', 'Vitoria-Gasteiz', -2.6727, 42.8467);
  const amurrio = place('amurrio', 'Amurrio', -3.0003, 43.0522);

  /** Vitoria-Gasteiz to Amurrio, as the engine has it: 42.4 km, 6.9 of them on no road told. */
  const byTheToll: TripRoute = {
    km: 42.4,
    minutes: 40,
    tolls: true,
    otherKm: 6.9,
    otherRoads: [],
    // Out of Vitoria-Gasteiz and into Amurrio, along their streets.
    otherLine: {
      type: 'MultiLineString',
      coordinates: [
        [
          [-2.9, 42.9],
          [-2.89, 42.92],
        ],
        [
          [-2.99, 43.04],
          [-3, 43.05],
        ],
      ],
    },
    stretches: [
      { road: 'N-622', from: 3.7, to: 23.6, direction: 'INCREASING', km: 19.8, line: null },
      { road: 'AP-68', from: 35.9, to: 29.7, direction: 'DECREASING', km: 6, line: null },
      { road: 'A-624', from: null, to: null, direction: null, km: 9.8, line: null },
    ],
  };
  const offTheToll: TripRoute = {
    km: 45.6,
    minutes: 47,
    tolls: false,
    otherKm: 7.8,
    otherRoads: [{ road: 'A-3608', km: 4.3 }],
    otherLine: null,
    stretches: [
      { road: 'A-2521', from: 23.2, to: 34.1, direction: 'INCREASING', km: 10.7, line: null },
    ],
  };

  const catalogue: Road[] = [
    road('N-622', ['Vitoria-Gasteiz', 'Zuia']),
    road('AP-68', ['Bilbao', 'Zambrana']),
    road('A-624', ['Amurrio', 'Artziniega']),
    road('A-2521', []),
  ];

  let http: HttpTestingController;
  let said: Confirmation[];
  /** The roads whose whole course the page asked for, to draw them with. */
  let wholeRoadsAsked: string[];

  /** A road's whole course, as the server would draw it: a line of its own for each. */
  function courseOf(code: string): MultiLineStringGeometry {
    return {
      type: 'MultiLineString',
      coordinates: [
        [
          [-3, 43],
          [-3 + code.length / 100, 43.1],
        ],
      ],
    };
  }

  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: 'trayecto', component: TripPage }]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(''),
        { provide: SwPush, useValue: { isEnabled: false } },
        {
          provide: IncidentStore,
          useValue: {
            loaded: () => true,
            error: () => undefined,
            inForce: () => [],
            inForceCollection: () => ({ type: 'FeatureCollection', features: [] }),
          },
        },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    said = [];
    TestBed.inject(Confirmations).said.subscribe((confirmation) => said.push(confirmation));
    wholeRoadsAsked = [];
  });

  function text(element: Element | null | undefined): string {
    return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  }

  /**
   * Lets what was just answered reach the page, and the page ask for what it needs next: an answer
   * is taken in a moment after it comes.
   */
  async function turn() {
    TestBed.tick();
    await Promise.resolve();
    TestBed.tick();
  }

  /**
   * Opens the page at an address, with the roads' catalogue in. What it goes on to ask for is not
   * waited for: the page is not at rest until that is answered.
   */
  async function open(url: string) {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url, TripPage);
    harness.detectChanges();
    http.expectOne('/api/v1/roads').flush(catalogue);
    await turn();
    return harness;
  }

  /** Answers the lines of the roads a drive is drawn with, and lets the page come to rest. */
  async function settle(harness: RouterTestingHarness) {
    await turn();
    http
      .match((request) => request.url === '/api/v1/roads/traces')
      .forEach((request) => {
        wholeRoadsAsked.push(...request.request.params.getAll('roads')!);
        request.flush(
          request.request.params.getAll('roads')!.map((code) => ({ code, trace: courseOf(code) })),
        );
      });
    await harness.fixture.whenStable();
    harness.detectChanges();
  }

  /** Opens the page with the two places in its address, and answers what it asks about them. */
  async function openWithDrive(trip: Partial<Trip> = {}) {
    const harness = await open('/trayecto?from=vitoria-gasteiz&to=amurrio');
    http.expectOne('/api/v1/places/vitoria-gasteiz').flush(vitoria);
    http.expectOne('/api/v1/places/amurrio').flush(amurrio);
    await turn();
    http.expectOne('/api/v1/trips?from=vitoria-gasteiz&to=amurrio&avoidTolls=false').flush({
      from: vitoria,
      to: amurrio,
      routes: [byTheToll],
      mapDate: '2026-12-26',
      ...trip,
    } satisfies Trip);
    await settle(harness);
    return harness;
  }

  it('asks for two places, and for no drive until it has them', async () => {
    const harness = await open('/trayecto');
    await harness.fixture.whenStable();
    const page = harness.routeNativeElement!;

    expect(text(page.querySelector('h1'))).toBe('Tu trayecto');
    expect([...page.querySelectorAll('mat-label')].map(text)).toEqual(['Desde', 'Hasta']);
    expect(text(page.querySelector('.check'))).toBe('Sin peajes');
    expect(page.querySelector('#trip-roads')).toBeNull();
    expect(page.querySelector('bd-live-map')).toBeNull();
    http.verify();
  });

  it('shows the roads of the drive, each with the stretch that is driven and its way', async () => {
    const harness = await openWithDrive();
    const page = harness.routeNativeElement!;

    expect(text(page.querySelector('.summary'))).toBe('42,4 km 40 min con peaje');
    expect([...page.querySelectorAll('.list li .road')].map(text)).toEqual([
      'N-622 Vitoria-Gasteiz – Zuia km 3,7–23,6 Hacia Zuia',
      'AP-68 Bilbao – Zambrana km 29,7–35,9 Hacia Bilbao',
      // No kilometre known on the drive: the road as a whole, either way.
      'A-624 Amurrio – Artziniega Toda la carretera',
    ]);
    // Streets and slip roads alone: there is no road among them to say anything of.
    expect([...page.querySelectorAll('.other')].map(text)).toEqual([
      'Y 6,9 km más por calles y otras vías.',
    ]);
    expect(text(page.querySelector('.source'))).toBe(
      'Trayecto calculado con el mapa de OpenStreetMap del 26 dic 2026.',
    );
    // Each road leads to its own page.
    expect(page.querySelector('.list li .open')?.getAttribute('href')).toBe('/carretera/n-622');
    expect(text(page.querySelector('.list li .open'))).toBe('Ver la N-622');
    expect(page.querySelector('bd-live-map')).not.toBeNull();
    http.verify();
  });

  it('draws on the map what is driven of each road, and the whole road where no line comes', async () => {
    const driven: MultiLineStringGeometry = {
      type: 'MultiLineString',
      coordinates: [
        [
          [-2.7, 42.88],
          [-2.86, 43.0],
        ],
      ],
    };
    const [n622, ap68, a624] = byTheToll.stretches;
    const harness = await openWithDrive({
      routes: [{ ...byTheToll, stretches: [{ ...n622, line: driven }, ap68, a624] }],
    });
    const map = harness.fixture.debugElement.query(By.directive(LiveMap))
      .componentInstance as LiveMap;

    // Only the roads that came with no line are asked for whole.
    expect(wholeRoadsAsked).toEqual(['AP-68', 'A-624']);
    expect(map.followed()).toEqual([
      { road: 'N-622', course: driven, ends: 'Vitoria-Gasteiz – Zuia' },
      { road: 'AP-68', course: courseOf('AP-68'), ends: 'Bilbao – Zambrana' },
      { road: 'A-624', course: courseOf('A-624'), ends: 'Amurrio – Artziniega' },
    ]);
    // And the rest of the drive as one thin line, so that it is seen whole.
    expect(map.rest()).toEqual(byTheToll.otherLine);
    // Framed around the two places and all that is drawn, with some room.
    expect(map.bounds()?.minLon).toBeCloseTo(-3.0003 - 0.02, 5);
    expect(map.bounds()?.maxLat).toBeCloseTo(43.1 + 0.02, 5);
  });

  it('frames the rest of the drive too, where it goes farther than its roads', async () => {
    const harness = await openWithDrive({
      routes: [
        {
          ...byTheToll,
          otherLine: {
            type: 'MultiLineString',
            coordinates: [
              [
                [-2.6, 42.8],
                [-2.5, 43.3],
              ],
            ],
          },
        },
      ],
    });
    const map = harness.fixture.debugElement.query(By.directive(LiveMap))
      .componentInstance as LiveMap;

    expect(map.bounds()?.maxLon).toBeCloseTo(-2.5 + 0.02, 5);
    expect(map.bounds()?.maxLat).toBeCloseTo(43.3 + 0.02, 5);
  });

  it('says which of the other kilometres are along roads Bidean has nothing about', async () => {
    const harness = await openWithDrive({
      routes: [
        { ...byTheToll, otherKm: 18.1, otherRoads: [{ road: 'BI-635', km: 13.4 }] },
        {
          ...offTheToll,
          otherRoads: [
            { road: 'BI-635', km: 13.4 },
            { road: 'GI-638', km: 2.1 },
          ],
        },
      ],
    });
    const page = harness.routeNativeElement!;

    expect([...page.querySelectorAll('.other')].map(text)).toEqual([
      'Y 18,1 km más por calles y otras vías.',
      'De ellos, 13,4 km por la BI-635, de la que Bidean no tiene datos.',
    ]);

    // The other way of making it goes along two of them.
    page.querySelectorAll<HTMLInputElement>('.ways input')[1].click();
    await settle(harness);
    expect(text(page.querySelectorAll('.other')[1])).toBe(
      'De ellos, por carreteras de las que Bidean no tiene datos: BI-635 (13,4 km), GI-638 (2,1 km).',
    );
  });

  it('follows the roads of the drive along their stretches, but those left out or followed already', async () => {
    const followed = TestBed.inject(FollowedRoads);
    followed.follow('AP-68');
    const harness = await openWithDrive();
    followed.loaded.set(true);
    harness.detectChanges();
    const page = harness.routeNativeElement!;
    const boxes = [...page.querySelectorAll<HTMLInputElement>('.list input[type=checkbox]')];

    // The one followed already says so, and cannot be left out: it stays as it is.
    expect(text(page.querySelectorAll('.list li .road')[1])).toContain('Ya la sigues');
    expect(boxes.map((box) => box.disabled)).toEqual([false, true, false]);

    boxes[2].click();
    harness.detectChanges();
    // With something to follow, the button is one a phone holds at the foot of its screen.
    expect(page.querySelector('.follow-bar')!.classList.contains('pinned')).toBe(true);
    page.querySelector<HTMLButtonElement>('button.follow')!.click();
    await harness.fixture.whenStable();

    expect(followed.list()).toEqual([
      { road: 'AP-68' },
      { road: 'N-622', way: 'INCREASING', from: 3.7, to: 23.6 },
    ]);
    expect(said.at(-1)?.text).toBe('Sigues 1 carretera de tu trayecto');
    expect(said.at(-1)?.action?.label).toBe('Activar notificaciones');

    // Nothing is left to follow: the button says why it does nothing.
    harness.detectChanges();
    expect(page.querySelector<HTMLButtonElement>('button.follow')!.disabled).toBe(true);
    expect(page.querySelector('.follow-bar')!.classList.contains('pinned')).toBe(false);
    expect(text(page.querySelector('.follow-note'))).toBe(
      'Ya sigues las carreteras de este trayecto, o las has desmarcado todas.',
    );
  });

  it('widens a road followed along less than the drive needs, and says it will', async () => {
    const followed = TestBed.inject(FollowedRoads);
    followed.followAll([{ road: 'N-622', way: 'INCREASING', from: 5, to: 10 }]);
    const harness = await openWithDrive();
    followed.loaded.set(true);
    harness.detectChanges();
    const page = harness.routeNativeElement!;
    const boxes = [...page.querySelectorAll<HTMLInputElement>('.list input[type=checkbox]')];

    // Followed, but not all that this drive goes along: it can be left out like any other.
    expect(text(page.querySelectorAll('.list li .road')[0])).toContain(
      'Sigues solo una parte: se ampliará',
    );
    expect(text(page.querySelectorAll('.list li .road')[0])).not.toContain('Ya la sigues');
    expect(boxes.map((box) => box.disabled)).toEqual([false, false, false]);

    page.querySelector<HTMLButtonElement>('button.follow')!.click();
    await harness.fixture.whenStable();

    expect(followed.list()[0]).toEqual({ road: 'N-622', way: 'INCREASING', from: 3.7, to: 23.6 });
    expect(followed.list()).toHaveLength(3);
    expect(said.at(-1)?.text).toBe('Sigues 3 carreteras de tu trayecto');
    // And now it takes in the drive: it says so, and stays as it is.
    harness.detectChanges();
    expect(text(page.querySelectorAll('.list li .road')[0])).toContain('Ya la sigues');
  });

  it('offers the other way of making the drive, and shows the roads of the one chosen', async () => {
    const harness = await openWithDrive({ routes: [byTheToll, offTheToll] });
    const page = harness.routeNativeElement!;

    expect([...page.querySelectorAll('.ways label')].map(text)).toEqual([
      'N-622, AP-68, A-624',
      'A-2521',
    ]);

    page.querySelectorAll<HTMLInputElement>('.ways input')[1].click();
    await settle(harness);

    expect(text(page.querySelector('.summary'))).toBe('45,6 km 47 min');
    expect([...page.querySelectorAll('.list li .road')].map(text)).toEqual([
      'A-2521 km 23,2–34,1 Km crecientes',
    ]);
  });

  it('asks for the drive again off the toll roads', async () => {
    const harness = await openWithDrive();
    const page = harness.routeNativeElement!;

    page.querySelector<HTMLInputElement>('.check input')!.click();
    // The address changes first, and the drive is asked for with it.
    await vi.waitFor(async () => {
      await turn();
      http
        .expectOne('/api/v1/trips?from=vitoria-gasteiz&to=amurrio&avoidTolls=true')
        .flush({ from: vitoria, to: amurrio, routes: [offTheToll], mapDate: '2026-12-26' });
    });
    await settle(harness);
    expect(text(page.querySelector('.summary'))).toBe('45,6 km 47 min');
    expect(page.querySelector<HTMLInputElement>('.check input')!.checked).toBe(true);
  });

  it('says so when no road joins the two places', async () => {
    const harness = await openWithDrive({ routes: [] });
    const page = harness.routeNativeElement!;

    expect(text(page.querySelector('.result'))).toBe(
      'No hemos encontrado un trayecto por carretera entre estos dos lugares.',
    );
    expect(page.querySelector('#trip-roads')).toBeNull();
  });

  it('asks for no drive from a place to itself', async () => {
    const twice = await open('/trayecto?from=amurrio&to=amurrio');
    http.match('/api/v1/places/amurrio').forEach((request) => request.flush(amurrio));
    await twice.fixture.whenStable();
    twice.detectChanges();
    expect(text(twice.routeNativeElement!.querySelector('.result'))).toBe(
      'Elige dos lugares distintos.',
    );
    // No drive is asked for.
    http.verify();
  });

  it('says why a drive cannot be worked out: too many asked for, or the engine away', async () => {
    const harness = await open('/trayecto?from=vitoria-gasteiz&to=amurrio');
    http.expectOne('/api/v1/places/vitoria-gasteiz').flush(vitoria);
    http.expectOne('/api/v1/places/amurrio').flush(amurrio);
    await turn();
    const page = harness.routeNativeElement!;
    const drive = '/api/v1/trips?from=vitoria-gasteiz&to=amurrio&avoidTolls=false';

    http.expectOne(drive).flush('', { status: 503, statusText: 'Service Unavailable' });
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(text(page.querySelector('.trouble p'))).toBe(
      'Ahora mismo no podemos calcular trayectos. El resto de Bidean sigue funcionando.',
    );

    // Asked again, and turned away this time for having asked too much.
    page.querySelector<HTMLButtonElement>('.trouble button')!.click();
    await turn();
    http.expectOne(drive).flush('', { status: 429, statusText: 'Too Many Requests' });
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(text(page.querySelector('.trouble'))).toBe(
      'Has buscado muchos trayectos seguidos. Espera unos minutos y vuelve a intentarlo.',
    );
  });

  function place(slug: string, name: string, longitude: number, latitude: number): Place {
    return {
      slug,
      name,
      otherNames: [],
      kind: 'TOWN',
      town: null,
      province: 'ARABA',
      longitude,
      latitude,
    };
  }

  function road(code: string, towns: string[]): Road {
    return {
      code,
      slug: code.toLowerCase(),
      kmFrom: 0,
      kmTo: 100,
      activeIncidents: 0,
      upcomingIncidents: 0,
      cameras: 0,
      pastIncidents: 0,
      inHistory: true,
      towns,
    };
  }
});
