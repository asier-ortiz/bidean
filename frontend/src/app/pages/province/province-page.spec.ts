import { Component, RESPONSE_INIT, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Title } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { SwPush } from '@angular/service-worker';
import { provideApiConfiguration } from '../../api/api-configuration';
import {
  FeatureIncidentProperties,
  IncidentProperties,
  MountainPass,
  ProvinceDetail,
  Road,
  WeatherWarning,
} from '../../api/models';
import { TypicalDurations } from '../../core/typical-durations';
import { LiveMap } from '../../map/live-map';
import { ProvincePage } from './province-page';

/** MapLibre needs WebGL, which the test DOM does not have. */
@Component({ selector: 'bd-live-map', template: '' })
class LiveMapStub {
  readonly incidents = input<{ features: unknown[] } | null>();
  readonly cameras = input<unknown>();
  readonly passes = input<unknown>();
  readonly fit = input<string>();
  readonly fitKey = input<string | null>();
  readonly bounds = input<unknown>();
  readonly area = input<unknown>();
  readonly label = input<string>();
}

const BIZKAIA: ProvinceDetail = {
  slug: 'bizkaia',
  province: 'BIZKAIA',
  bounds: { minLon: -3.47, minLat: 42.96, maxLon: -2.39, maxLat: 43.48 },
  outline: {
    type: 'MultiLineString',
    coordinates: [
      [
        [-3.4, 43.0],
        [-2.4, 43.0],
        [-2.4, 43.4],
        [-3.4, 43.0],
      ],
    ],
  },
  // By name, as the API gives them.
  towns: [
    { slug: 'barakaldo', name: 'Barakaldo', population: 100_000 },
    { slug: 'bilbao', name: 'Bilbao', population: 350_000 },
    { slug: 'orozko', name: 'Orozko', population: 2_600 },
  ],
};

describe('ProvincePage', () => {
  const response: ResponseInit = {};

  beforeEach(async () => {
    delete response.status;
    TestBed.configureTestingModule({
      imports: [ProvincePage],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(''),
        // The follow star talks to the alerts, which need a service worker the tests do not have.
        { provide: SwPush, useValue: { isEnabled: false } },
        { provide: RESPONSE_INIT, useValue: response },
        { provide: TypicalDurations, useValue: { byType: () => new Map() } },
      ],
    }).overrideComponent(ProvincePage, {
      remove: { imports: [LiveMap] },
      add: { imports: [LiveMapStub] },
    });
    await TestBed.compileComponents();
  });

  async function open(slug: string) {
    const fixture = TestBed.createComponent(ProvincePage);
    fixture.componentRef.setInput('slug', slug);
    fixture.detectChanges();
    return fixture;
  }

  /** Answers the page's five requests for a province. */
  function flush(
    slug: string,
    province: ProvinceDetail,
    incidents: FeatureIncidentProperties[],
    roads: Road[],
    bulletin: MountainPass[] = [],
    warnings: WeatherWarning[] = [],
  ): void {
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`/api/v1/provinces/${slug}`).flush(province);
    http
      .expectOne(`/api/v1/incidents/active?province=${slug}&includeUpcoming=true`)
      .flush({ type: 'FeatureCollection', features: incidents });
    http.expectOne(`/api/v1/roads?province=${slug}`).flush(roads);
    http
      .expectOne(`/api/v1/cameras?province=${slug}`)
      .flush({ type: 'FeatureCollection', features: [] });
    http.expectOne('/api/v1/passes').flush(bulletin);
    http.expectOne('/api/v1/weather/warnings').flush({ readAt: '2026-12-18T07:30:00Z', warnings });
  }

  it('shows what is in force in the province, what is announced, its roads and its towns', async () => {
    const fixture = await open('bizkaia');
    flush(
      'bizkaia',
      BIZKAIA,
      [
        incident('GUID_1', { type: 'ROADWORKS', road: 'BI-631', kmFrom: 2, towns: ['bilbao'] }),
        incident('GUID_2', { type: 'ACCIDENT', road: 'A-8', kmFrom: 117, towns: ['bilbao'] }),
        incident('GUID_3', { type: 'ACCIDENT', road: 'A-8', kmFrom: 121, towns: ['barakaldo'] }),
        incident('GUID_4', { type: 'EVENT', road: 'N-634', kmFrom: 100, upcoming: true }),
      ],
      // The catalogue's order.
      [road('A-8', ['Galdakao', 'Muskiz']), road('AP-68'), road('BI-631', ['Bilbao', 'Bermeo'])],
    );
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('h1')?.textContent).toBe('Tráfico en Bizkaia');
    expect(text(page.querySelector('.status'))).toBe('3 incidencias en vigor · 1 programada');
    // The accidents before the works, whatever order they came in.
    const now = [...page.querySelectorAll('#province-now-list bd-incident-card')].map(text);
    expect(now).toHaveLength(3);
    expect(now[0]).toContain('Accidente');
    expect(now[2]).toContain('Obras');
    expect(
      page.querySelectorAll('[aria-labelledby="province-upcoming"] bd-incident-card'),
    ).toHaveLength(1);

    // The roads with something on them first, the worst first; then by network.
    const roads = [...page.querySelectorAll('#province-road-list .row')].map(text);
    expect(roads).toEqual([
      'A-8 Galdakao – Muskiz 2 incidencias aquí',
      'BI-631 Bilbao – Bermeo 1 incidencia aquí',
      'AP-68 sin incidencias aquí',
    ]);

    // The largest towns first, each with what is in force within it and the way to its page.
    const towns = [...page.querySelectorAll('#province-town-list .row')];
    expect(towns.map(text)).toEqual(['Bilbao 2 incidencias', 'Barakaldo 1 incidencia', 'Orozko']);
    expect(towns[0].getAttribute('href')).toBe('/localidad/bilbao');

    expect(TestBed.inject(Title).getTitle()).toBe(
      'Tráfico en Bizkaia ahora: incidencias, obras y puertos de montaña · Bidean',
    );
  });

  it('frames the province on the map, with its limit and what is in force', async () => {
    const fixture = await open('bizkaia');
    flush(
      'bizkaia',
      BIZKAIA,
      [incident('GUID_1', { type: 'ACCIDENT', road: 'A-8', kmFrom: 117 })],
      [],
    );
    await fixture.whenStable();

    const map = fixture.debugElement.query((element) => element.name === 'bd-live-map')
      .componentInstance as LiveMapStub;
    expect(map.bounds()).toEqual(BIZKAIA.bounds);
    expect(map.area()).toEqual(BIZKAIA.outline);
    expect(map.incidents()?.features).toHaveLength(1);
  });

  it('says how its mountain passes are, and leads to them on the page of the passes', async () => {
    const fixture = await open('bizkaia');
    flush(
      'bizkaia',
      BIZKAIA,
      [],
      [],
      [
        pass('Urkiola', 'BI-623', 'BIZKAIA', 'CHAINS'),
        pass('Barazar', 'N-240', 'BIZKAIA', 'OPEN'),
        pass('Altube', 'AP-68', 'ARABA', 'CLOSED'),
      ],
    );
    await fixture.whenStable();
    const passes = (fixture.nativeElement as HTMLElement).querySelector('.passes')!;

    // Its own two, of which one asks for chains: Altube is Álava's.
    expect([...passes.querySelectorAll('strong')].map(text)).toEqual(['Urkiola']);
    const link = passes.querySelector('bd-passes-link a')!;
    expect(text(link)).toBe('Puertos de montaña: uno pide precaución o cadenas, o está cerrado');
    expect(link.getAttribute('href')).toBe('/puertos#province-BIZKAIA');
  });

  it('says what Euskalmet warns of in its zones, and not in the other provinces', async () => {
    const fixture = await open('bizkaia');
    flush(
      'bizkaia',
      BIZKAIA,
      [],
      [],
      [],
      [warning('BIZKAIA_INTERIOR', 'BIZKAIA', 'SNOW'), warning('TRANSITION', 'ARABA', 'FROST')],
    );
    await fixture.whenStable();
    const weather = (fixture.nativeElement as HTMLElement).querySelector('.weather')!;

    expect(text(weather.querySelector('h2'))).toBe('Avisos meteorológicos');
    expect([...weather.querySelectorAll('li strong')].map(text)).toEqual(['Nieve']);
    expect(text(weather.querySelector('.where'))).toContain('Interior de Bizkaia');
  });

  it('leaves the passes out when there is no bulletin, as out of season', async () => {
    const fixture = await open('bizkaia');
    flush('bizkaia', BIZKAIA, [], []);
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).querySelector('.passes')).toBeNull();
  });

  it('shows a province reached under another of its names at its own address', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = await open('alava');
    flush('alava', { ...BIZKAIA, slug: 'araba-alava', province: 'ARABA', towns: [] }, [], []);
    await fixture.whenStable();

    expect(navigate).toHaveBeenCalledWith('/provincia/araba-alava', { replaceUrl: true });
    expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toBe(
      'Tráfico en Álava',
    );
  });

  it('says so, with a 404, when no province goes by that name', async () => {
    const fixture = await open('navarra');
    const http = TestBed.inject(HttpTestingController);
    // Every request the page makes for it, but the passes and the warnings, which are no province's.
    const others = ['/api/v1/passes', '/api/v1/weather/warnings'];
    for (const request of http.match((sent) => !others.includes(sent.url))) {
      request.flush({ title: 'Province not found' }, { status: 404, statusText: 'Not Found' });
    }
    http.expectOne('/api/v1/passes').flush([]);
    http.expectOne('/api/v1/weather/warnings').flush({ readAt: null, warnings: [] });
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toBe(
      'No conocemos esa provincia',
    );
    expect(response.status).toBe(404);
  });
});

function text(element: Element | null | undefined): string {
  return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
}

function incident(
  id: string,
  properties: Partial<IncidentProperties> & Pick<IncidentProperties, 'type' | 'road' | 'kmFrom'>,
): FeatureIncidentProperties {
  return {
    type: 'Feature',
    id,
    geometry: { type: 'Point', coordinates: [-2.93, 43.26] },
    properties: {
      detail: properties.type === 'ACCIDENT' ? 'accident' : 'roadworks',
      kmTo: null,
      junction: false,
      direction: null,
      travelDirection: 'UNKNOWN',
      municipality: null,
      province: 'BIZKAIA',
      trafficImpact: null,
      // An hour ago, whenever the test runs: an accident published for hours may be over and goes last.
      validFrom: new Date(Date.now() - 3600_000).toISOString(),
      validUntil: null,
      upcoming: false,
      status: 'ACTIVE',
      firstSeenAt: '2026-12-18T08:00:00Z',
      lastSeenAt: '2026-12-18T09:00:00Z',
      clearedAt: null,
      position: 'PUBLISHED',
      towns: [],
      provinces: ['BIZKAIA'],
      ...properties,
    },
  };
}

function road(code: string, towns: string[] = []): Road {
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

function warning(
  zone: WeatherWarning['zone'],
  province: WeatherWarning['province'],
  cause: WeatherWarning['cause'],
): WeatherWarning {
  return {
    id: `${zone}/2026-12-18/${cause}`,
    zone,
    province,
    day: '2026-12-18',
    severity: 'YELLOW',
    cause,
    spanish: 'Aviso Amarillo.',
    basque: null,
    issuedAt: '2026-12-18T06:00:00Z',
  };
}

function pass(
  name: string,
  road: string,
  province: MountainPass['province'],
  state: MountainPass['cars'],
): MountainPass {
  return {
    id: `${road}/${name}`,
    name,
    road,
    province,
    direction: null,
    cause: null,
    cars: state,
    lorries: state,
    articulated: state,
    level: '',
    reportedAt: '2026-12-18T06:18:18Z',
    longitude: -2.6,
    latitude: 43.1,
  };
}
