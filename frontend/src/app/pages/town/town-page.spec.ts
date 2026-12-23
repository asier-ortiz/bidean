import { Component, RESPONSE_INIT, input } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Meta, Title } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { SwPush } from '@angular/service-worker';
import { provideApiConfiguration } from '../../api/api-configuration';
import {
  FeatureCameraProperties,
  FeatureIncidentProperties,
  IncidentProperties,
  Road,
  TownDetail,
} from '../../api/models';
import { TypicalDurations } from '../../core/typical-durations';
import { LiveMap } from '../../map/live-map';
import { TownPage } from './town-page';

/** MapLibre needs WebGL, which the test DOM does not have. */
@Component({ selector: 'bd-live-map', template: '' })
class LiveMapStub {
  readonly incidents = input<{ features: unknown[] } | null>();
  readonly cameras = input<unknown>();
  readonly fit = input<string>();
  readonly fitKey = input<string | null>();
  readonly bounds = input<unknown>();
  readonly area = input<unknown>();
  readonly label = input<string>();
}

const BILBAO: TownDetail = {
  slug: 'bilbao',
  name: 'Bilbao',
  otherNames: [],
  province: 'BIZKAIA',
  bounds: { minLon: -3.0, minLat: 43.2, maxLon: -2.88, maxLat: 43.3 },
  outline: {
    type: 'MultiLineString',
    coordinates: [
      [
        [-3.0, 43.2],
        [-2.88, 43.2],
        [-2.88, 43.3],
        [-3.0, 43.2],
      ],
    ],
  },
};

describe('TownPage', () => {
  const response: ResponseInit = {};

  beforeEach(async () => {
    delete response.status;
    TestBed.configureTestingModule({
      imports: [TownPage],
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
    }).overrideComponent(TownPage, {
      remove: { imports: [LiveMap] },
      add: { imports: [LiveMapStub] },
    });
    await TestBed.compileComponents();
  });

  async function open(slug: string) {
    const fixture = TestBed.createComponent(TownPage);
    fixture.componentRef.setInput('slug', slug);
    fixture.detectChanges();
    return fixture;
  }

  /** Answers the page's four requests for a town. */
  function flush(
    slug: string,
    town: TownDetail,
    incidents: FeatureIncidentProperties[],
    roads: Road[],
    cameras: FeatureCameraProperties[],
  ): void {
    const http = TestBed.inject(HttpTestingController);
    http.expectOne(`/api/v1/towns/${slug}`).flush(town);
    http
      .expectOne(`/api/v1/incidents/active?town=${slug}&includeUpcoming=true`)
      .flush({ type: 'FeatureCollection', features: incidents });
    http.expectOne(`/api/v1/roads?town=${slug}`).flush(roads);
    http
      .expectOne(`/api/v1/cameras?town=${slug}`)
      .flush({ type: 'FeatureCollection', features: cameras });
  }

  it('keeps the room of what is coming while the town loads, as shapes, and says that it is loading', async () => {
    const fixture = await open('bilbao');
    const page = fixture.nativeElement as HTMLElement;
    const http = TestBed.inject(HttpTestingController);

    // Nothing is known yet, not even the town's name: its heading itself is a shape.
    expect(page.querySelector('h1')).toBeNull();
    expect(page.querySelector('.head .title-skeleton')).not.toBeNull();
    expect(page.querySelector('.head .visually-hidden')?.textContent).toBe('Cargando…');
    expect(page.querySelectorAll('bd-skeleton-cards .card')).toHaveLength(1);
    expect(page.querySelector('.map-area .skeleton-map')).not.toBeNull();

    // The town comes before what is in it: its heading and its map are drawn, the rest waits.
    http.expectOne('/api/v1/towns/bilbao').flush(BILBAO);
    // Not "until stable": the other requests are still out.
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    expect(page.querySelector('h1')?.textContent).toBe('Tráfico en Bilbao');
    expect(text(page.querySelector('.status'))).toBe('Cargando…');
    expect(page.querySelector('.status .skeleton')?.getAttribute('aria-hidden')).toBe('true');
    expect(page.querySelectorAll('bd-skeleton-cards .card')).toHaveLength(1);
    expect(page.querySelector('.skeleton-map')).toBeNull();
    expect(page.querySelector('bd-live-map')).not.toBeNull();

    http.expectOne('/api/v1/incidents/active?town=bilbao&includeUpcoming=true').flush({
      type: 'FeatureCollection',
      features: [incident('GUID_1', { type: 'ACCIDENT', road: 'A-8', kmFrom: 117 })],
    });
    http.expectOne('/api/v1/roads?town=bilbao').flush([road('A-8')]);
    http
      .expectOne('/api/v1/cameras?town=bilbao')
      .flush({ type: 'FeatureCollection', features: [] });
    await fixture.whenStable();

    expect(page.querySelector('.skeleton')).toBeNull();
    expect(page.querySelector('bd-skeleton-cards')).toBeNull();
    expect(page.textContent).not.toContain('Cargando…');
    expect(text(page.querySelector('.status'))).toBe('1 incidencia en vigor');
  });

  it('shows what is in force in the town, what is announced, its roads and its cameras', async () => {
    const fixture = await open('bilbao');
    flush(
      'bilbao',
      BILBAO,
      [
        incident('GUID_1', { type: 'ROADWORKS', road: 'BI-631', kmFrom: 2 }),
        incident('GUID_2', { type: 'ACCIDENT', road: 'A-8', kmFrom: 117 }),
        incident('GUID_3', { type: 'EVENT', road: 'N-634', kmFrom: 100, upcoming: true }),
      ],
      [road('A-8', ['Galdakao', 'Muskiz']), road('BI-631', ['Bilbao', 'Bermeo']), road('N-634')],
      [camera('2:13', 'A-8'), camera('2:20', 'BI-631')],
    );
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;

    // Its province, which leads to the province's own page.
    expect(text(page.querySelector('.province'))).toBe('Bizkaia');
    expect(page.querySelector('.province a')?.getAttribute('href')).toBe('/provincia/bizkaia');
    expect(page.querySelector('h1')?.textContent).toBe('Tráfico en Bilbao');
    expect(text(page.querySelector('.status'))).toBe('2 incidencias en vigor · 1 programada');
    // The accident before the works, whatever order they came in.
    const now = [...page.querySelectorAll('#town-now-list bd-incident-card')].map((card) =>
      text(card),
    );
    expect(now).toHaveLength(2);
    expect(now[0]).toContain('Accidente');
    expect(now[0]).toContain('A-8');
    expect(
      page.querySelectorAll('[aria-labelledby="town-upcoming"] bd-incident-card'),
    ).toHaveLength(1);
    expect(page.querySelectorAll('.cameras figure, .cameras li')).not.toHaveLength(0);
    expect(text(page.querySelector('#town-cameras'))).toBe('Cámaras (2)');
  });

  it('lists the roads with something on them here first, and says how much', async () => {
    const fixture = await open('bilbao');
    flush(
      'bilbao',
      BILBAO,
      [
        incident('GUID_1', { type: 'ROADWORKS', road: 'BI-631', kmFrom: 2 }),
        incident('GUID_2', { type: 'ROADWORKS', road: 'BI-631', kmFrom: 4 }),
        incident('GUID_3', { type: 'ACCIDENT', road: 'N-634', kmFrom: 100 }),
      ],
      // The catalogue's order: the A-8 would come first.
      [road('A-8', ['Galdakao', 'Muskiz']), road('BI-631', ['Bilbao', 'Bermeo']), road('N-634')],
      [],
    );
    await fixture.whenStable();

    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.road-list li')].map(
      (row) => text(row.querySelector('.row')),
    );
    expect(rows).toEqual([
      'N-634 1 incidencia aquí',
      'BI-631 Bilbao – Bermeo 2 incidencias aquí',
      'A-8 Galdakao – Muskiz sin incidencias aquí',
    ]);
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('.road-list a')?.getAttribute('href'),
    ).toBe('/carretera/n-634');
  });

  it('says so when nothing is going on, and still shows the roads', async () => {
    const fixture = await open('bilbao');
    flush('bilbao', BILBAO, [], [road('A-8')], []);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;

    expect(text(page.querySelector('.status'))).toBe('Sin incidencias en vigor');
    expect(text(page.querySelector('.empty'))).toBe(
      'Nada que destacar: no hay incidencias publicadas en Bilbao.',
    );
    expect(page.querySelector('#town-upcoming')).toBeNull();
    expect(page.querySelector('.cameras')).toBeNull();
    expect(page.querySelectorAll('.road-list li')).toHaveLength(1);
  });

  it('folds the works past the first cards, and the roads and cameras past a handful', async () => {
    const fixture = await open('bilbao');
    flush(
      'bilbao',
      BILBAO,
      Array.from({ length: 10 }, (_, i) =>
        incident(`GUID_${i}`, { type: 'ROADWORKS', road: 'BI-631', kmFrom: i }),
      ),
      Array.from({ length: 12 }, (_, i) => road(`BI-${3700 + i}`)),
      Array.from({ length: 9 }, (_, i) => camera(`2:${i}`, 'A-8')),
    );
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelectorAll('#town-now-list bd-incident-card')).toHaveLength(6);
    expect(text(page.querySelector('.incidents .more'))).toBe('Ver 4 obras más');
    expect(page.querySelectorAll('.road-list li')).toHaveLength(8);
    expect(text(page.querySelector('.roads .more'))).toBe('Ver las 12 carreteras');
    expect(text(page.querySelector('.cameras .more'))).toBe('Ver las 9 cámaras');

    page.querySelector<HTMLButtonElement>('.incidents .more')!.click();
    page.querySelector<HTMLButtonElement>('.roads .more')!.click();
    await fixture.whenStable();

    expect(page.querySelectorAll('#town-now-list bd-incident-card')).toHaveLength(10);
    expect(page.querySelectorAll('.road-list li')).toHaveLength(12);
    expect(page.querySelector('.roads .more')).toBeNull();
  });

  it('gives the map what is in force with a position, and the limit of the town', async () => {
    const fixture = await open('bilbao');
    flush(
      'bilbao',
      BILBAO,
      [
        incident('GUID_1', { type: 'ACCIDENT', road: 'A-8', kmFrom: 117 }),
        // In Bilbao by the feed's word alone: no position to draw.
        { ...incident('GUID_2', { type: 'ROADWORKS', road: 'BI-631', kmFrom: 2 }), geometry: null },
        incident('GUID_3', { type: 'EVENT', road: 'N-634', kmFrom: 100, upcoming: true }),
      ],
      [],
      [],
    );
    await fixture.whenStable();

    const map = fixture.debugElement.query((element) => element.name === 'bd-live-map')
      .componentInstance as LiveMapStub;
    expect(map.incidents()?.features).toHaveLength(1);
    expect(map.bounds()).toEqual(BILBAO.bounds);
    expect(map.area()).toEqual(BILBAO.outline);
    expect(map.fitKey()).toBe('bilbao');
  });

  it('titles the page for whoever searches the traffic in the town', async () => {
    const fixture = await open('bilbao');
    flush('bilbao', BILBAO, [], [], []);
    await fixture.whenStable();

    expect(TestBed.inject(Title).getTitle()).toBe(
      'Tráfico en Bilbao ahora: incidencias, obras y cámaras · Bidean',
    );
    expect(TestBed.inject(Meta).getTag('name="description"')?.content).toContain(
      'El tráfico en Bilbao en tiempo real',
    );
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toContain(
      '/es/localidad/bilbao',
    );
    expect(
      document.head.querySelector('link[rel="alternate"][hreflang="eu"]')?.getAttribute('href'),
    ).toContain('/eu/herria/bilbao');
  });

  it("moves to the town's own address when reached under a shorter one", async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = await open('donostia');
    flush(
      'donostia',
      { ...BILBAO, slug: 'donostia-san-sebastian', name: 'Donostia/San Sebastián' },
      [],
      [],
      [],
    );
    await fixture.whenStable();

    expect(navigate).toHaveBeenCalledWith('/localidad/donostia-san-sebastian', {
      replaceUrl: true,
    });
    // The page of the address it came by already says which town it is.
    expect(document.head.querySelector('link[rel="canonical"]')?.getAttribute('href')).toContain(
      '/es/localidad/donostia-san-sebastian',
    );
  });

  it('says so when no town goes by that name, with a 404 for search engines', async () => {
    const fixture = await open('atlantis');
    const http = TestBed.inject(HttpTestingController);
    for (const request of http.match(() => true)) {
      request.flush({ title: 'Town not found' }, { status: 404, statusText: 'Not Found' });
    }
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('h1')?.textContent).toBe('No conocemos esa localidad');
    expect(page.querySelector('.layout')).toBeNull();
    expect(response.status).toBe(404);
    expect(TestBed.inject(Meta).getTag('name="robots"')?.content).toBe('noindex');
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
      towns: ['bilbao'],
      provinces: [],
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

function camera(id: string, road: string): FeatureCameraProperties {
  return {
    type: 'Feature',
    id,
    geometry: { type: 'Point', coordinates: [-2.93, 43.26] },
    properties: {
      name: `Cámara ${id}`,
      road,
      km: 1,
      address: null,
      sourceId: '2',
      updatedAt: '2026-12-18T00:00:00Z',
      // Now, whenever the test runs: a camera silent for a day is left out.
      imageAt: new Date().toISOString(),
    },
  };
}
