import { Component, RESPONSE_INIT, input } from '@angular/core';
import { DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter } from '@angular/router';
import { SwPush } from '@angular/service-worker';
import { provideApiConfiguration } from '../../api/api-configuration';
import {
  FeatureCollectionCameraProperties,
  MountainPass,
  FeatureCollectionIncidentProperties,
} from '../../api/models';
import { FollowedRoads } from '../../core/followed-roads';
import { TypicalDurations } from '../../core/typical-durations';
import { LiveMap } from '../../map/live-map';
import { RoadPage } from './road-page';

/** MapLibre needs WebGL, which the test DOM does not have. */
@Component({ selector: 'bd-live-map', template: '' })
class LiveMapStub {
  readonly incidents = input<unknown>();
  readonly cameras = input<unknown>();
  readonly passes = input<unknown>();
  readonly fit = input<string>();
  readonly fitKey = input<string | null>();
  readonly road = input<string | null>();
  readonly bounds = input<unknown>();
  readonly trace = input<unknown>();
  readonly traceExact = input<boolean>();
  readonly focus = input<string | null>();
  readonly label = input<string>();
}

describe('RoadPage', () => {
  const response: ResponseInit = {};
  // The test DOM lays nothing out and cannot scroll. Every card measures there as hidden under the
  // header, so the page scrolls to the one in focus: these tests watch it do so.
  const scrolled = vi.fn();

  beforeEach(async () => {
    scrolled.mockClear();
    Element.prototype.scrollIntoView = scrolled;
    TestBed.configureTestingModule({
      imports: [RoadPage],
      // The history is loaded when scrolled to; these tests leave it as its placeholder.
      deferBlockBehavior: DeferBlockBehavior.Manual,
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
    }).overrideComponent(RoadPage, {
      remove: { imports: [LiveMap] },
      add: { imports: [LiveMapStub] },
    });
    await TestBed.compileComponents();
  });

  async function open(slug: string) {
    const fixture = TestBed.createComponent(RoadPage);
    fixture.componentRef.setInput('code', slug);
    fixture.detectChanges();
    return fixture;
  }

  /** The AP-68 from Bilbao to Zambrana: an accident towards Bilbao, a race planned towards Zaragoza. */
  function flushAp68(
    cameras: FeatureCollectionCameraProperties['features'] = [],
    passes: MountainPass[] = [],
    collection: FeatureCollectionIncidentProperties = incidents(),
    towns = ['Bilbao', 'Orozko', 'Zambrana'],
  ) {
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/roads/AP-68').flush({
      code: 'AP-68',
      slug: 'ap-68',
      kmFrom: 0,
      kmTo: 75,
      activeIncidents: 1,
      upcomingIncidents: 1,
      cameras: 0,
      pastIncidents: 0,
      inHistory: true,
      towns,
      provinces: [],
      // Bilbao and Zambrana are towns with a page; Orozko stands here for a village that has none.
      townSlugs: { Bilbao: 'bilbao', Zambrana: 'zambrana' },
      bounds: { minLon: -3.0, minLat: 42.6, maxLon: -2.8, maxLat: 43.3 },
      trace: null,
      // One of each kind of other name a road may have, whichever road has them.
      otherNames: [
        { name: 'BI-10', kind: 'STRETCH', kmFrom: 115, kmTo: 126.5 },
        { name: 'AP-636', kind: 'ALSO', kmFrom: null, kmTo: null },
        { name: 'GI-632', kind: 'FORMER', kmFrom: null, kmTo: null },
      ],
    });
    http.expectOne('/api/v1/incidents/active?road=AP-68&includeUpcoming=true').flush(collection);
    http
      .expectOne('/api/v1/cameras?road=AP-68')
      .flush({ type: 'FeatureCollection', features: cameras });
    http.expectOne('/api/v1/passes?road=AP-68').flush(passes);
  }

  it('keeps the room of what is coming while the road loads, as shapes, and says that it is loading', async () => {
    const fixture = await open('ap-68');
    const page = fixture.nativeElement as HTMLElement;

    // The heading is known from the address; its towns, its state, its strip and its cards are shapes.
    expect(page.querySelector('h1')?.textContent).toContain('Estado de la AP-68 ahora');
    expect(page.querySelector('.towns-skeleton')).not.toBeNull();
    expect(page.querySelector('.status')?.textContent?.trim()).toBe('Cargando…');
    expect(page.querySelector('.status .skeleton')?.getAttribute('aria-hidden')).toBe('true');
    expect(page.querySelector('.strip-skeleton')).not.toBeNull();
    expect(page.querySelector('bd-road-strip')).toBeNull();
    expect(page.querySelectorAll('bd-skeleton-cards .card')).toHaveLength(2);

    flushAp68();
    await fixture.whenStable();

    expect(page.querySelector('.skeleton')).toBeNull();
    expect(page.querySelector('bd-skeleton-cards')).toBeNull();
    expect(page.textContent).not.toContain('Cargando…');
    expect(page.querySelector('bd-road-strip')).not.toBeNull();
  });

  it('shows what is in force now and what is planned', async () => {
    const fixture = await open('ap-68');
    flushAp68();
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('h1')?.textContent).toContain('Estado de la AP-68 ahora');
    expect(page.querySelector('.towns')?.textContent?.replace(/\s+/g, ' ')).toContain(
      'Bilbao · Orozko · Zambrana',
    );
    // Each town leads to its page; a place that is not one is only named.
    expect([...page.querySelectorAll('.towns a')].map((link) => link.getAttribute('href'))).toEqual(
      ['/localidad/bilbao', '/localidad/zambrana'],
    );
    // A stretch of the road that goes by another name, as the A-8's through Bilbao does; another
    // the whole of it goes by, as the A-636 is the AP-636 of the maps; and the one it had before.
    expect(
      [...page.querySelectorAll('.other-name')].map((name) => name.textContent?.trim()),
    ).toEqual([
      'Su nombre oficial en el tramo km 115–126,5 es BI-10.',
      'También figura como la AP-636.',
      'Antes era la GI-632.',
    ]);
    expect(page.querySelector('.status')?.textContent).toContain('1 incidencia en vigor');
    expect(
      document.head.querySelector('meta[name="description"]')?.getAttribute('content'),
    ).toContain('AP-68 (Bilbao – Zambrana)');
    expect(page.querySelectorAll('bd-incident-card')).toHaveLength(2);
    expect(page.querySelector('#upcoming-title')).not.toBeNull();
    expect(page.querySelectorAll('bd-road-strip .marker')).toHaveLength(1);

    // The map draws the road and frames it where the API says it lies.
    const map = fixture.debugElement.query(By.directive(LiveMapStub))
      .componentInstance as LiveMapStub;
    expect(map.road()).toBe('AP-68');
    expect(map.bounds()).toEqual({ minLon: -3.0, minLat: 42.6, maxLon: -2.8, maxLat: 43.3 });
  });

  it('leaves out what only concerns the other way, once the visitor picks one', async () => {
    const fixture = await open('ap-68');
    flushAp68();
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const ways = [...page.querySelectorAll<HTMLInputElement>('.ways input')];

    // "Both" carries its two names: the style sheet shows the long one, or the short one on a phone.
    const both = ways[0].parentElement;
    expect(both?.querySelector('.long')?.textContent?.trim()).toBe('Los dos sentidos');
    expect(both?.querySelector('.short')?.textContent?.trim()).toBe('Ambos');
    expect(both?.querySelectorAll('span')).toHaveLength(2);
    expect(ways.slice(1).map((input) => input.parentElement?.textContent?.trim())).toEqual([
      'Hacia Zambrana',
      'Hacia Bilbao',
    ]);
    expect(ways[0].checked).toBe(true);
    // While no way is chosen, each says what it has ahead: the accident is towards Bilbao.
    const summaries = () =>
      [...page.querySelectorAll('.way-summaries li')].map((line) =>
        line.textContent?.replace(/\s+/g, ' ').trim(),
      );
    expect(summaries()).toEqual([
      'Hacia Zambrana: sin incidencias',
      'Hacia Bilbao: 1 accidente Retenciones',
    ]);

    ways[1].click();
    await fixture.whenStable();
    expect(summaries()).toEqual([]);
    // The accident is towards Bilbao; the race, planned towards Zaragoza, stays.
    expect(page.querySelectorAll('bd-incident-card')).toHaveLength(1);
    expect(page.querySelector('.status')?.textContent).toContain('Sin incidencias en vigor');
    // Followed from here, the road is followed in the way shown.
    (page.querySelector('bd-follow-button button') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(TestBed.inject(FollowedRoads).wayOf('AP-68')).toBe('INCREASING');

    ways[2].click();
    await fixture.whenStable();
    expect(page.querySelector('.status')?.textContent).toContain('1 incidencia en vigor');
    expect(page.querySelector('#upcoming-title')).toBeNull();
  });

  it('shows the incident the URL points at in place, with the nearest camera', async () => {
    const fixture = await open('ap-68');
    flushAp68([camera('Zuia', 31, [-2.8997, 43.0185]), camera('Altube', 40, [-2.88, 42.97])]);
    await TestBed.inject(Router).navigate([], { fragment: 'incident-GUID_1' });
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const map = fixture.debugElement.query(By.directive(LiveMapStub))
      .componentInstance as LiveMapStub;

    const focused = page.querySelectorAll('bd-incident-card.focused');
    expect([...focused].map((card) => card.id)).toEqual(['incident-GUID_1']);
    expect(focused[0].querySelector('.camera')?.textContent?.replace(/\s+/g, ' ')).toContain(
      'Cámara más cercana: Zuia a 1,1 km',
    );
    expect(page.querySelectorAll('bd-road-strip .marker.focused')).toHaveLength(1);
    expect(map.focus()).toBe('GUID_1');
    // Out of sight, the card is scrolled to and outlined for a moment.
    expect(scrolled.mock.contexts).toHaveLength(1);
    expect(scrolled.mock.contexts[0]).toBe(focused[0]);
    expect(focused[0].classList).toContain('highlight');

    // In force and with a position: nothing to say under the map, and only it on the strip.
    const onMap = () =>
      (map.incidents() as FeatureCollectionIncidentProperties).features.map(
        (feature) => feature.id,
      );
    expect(onMap()).toEqual(['GUID_1']);
    expect(page.querySelector('.unplaced')).toBeNull();
    expect(page.querySelectorAll('bd-road-strip .marker')).toHaveLength(1);

    // A planned incident is shown in place too: on the strip and the map, which otherwise leave out
    // what has not started, and marked as planned. It has no camera near. The feed gave it no
    // coordinates, which is said under the map rather than left for the reader to wonder at.
    await TestBed.inject(Router).navigate([], { fragment: 'incident-GUID_2' });
    await fixture.whenStable();
    expect(page.querySelector('bd-incident-card.focused')?.id).toBe('incident-GUID_2');
    expect(page.querySelector('bd-incident-card .camera')).toBeNull();
    expect(onMap()).toEqual(['GUID_1', 'GUID_2']);
    expect(
      page.querySelector('bd-road-strip .marker.upcoming.focused')?.getAttribute('aria-label'),
    ).toBe('Programada: Evento, km 12');
    expect(page.querySelector('.unplaced')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'La incidencia seleccionada no está en el mapa: la fuente da su kilómetro, pero no sus coordenadas.',
    );
    expect(scrolled).toHaveBeenCalledTimes(2);
    expect([...page.querySelectorAll('.highlight')].map((card) => card.id)).toEqual([
      'incident-GUID_2',
    ]);

    // Let go of (its cross leads to the page with no incident named), the page shows none in place:
    // no card stands out, the strip marks none and the map goes nowhere.
    expect(page.querySelector('bd-incident-card.focused .unfocus')).not.toBeNull();
    await TestBed.inject(Router).navigate([]);
    await fixture.whenStable();
    expect(page.querySelector('bd-incident-card.focused')).toBeNull();
    expect(page.querySelectorAll('bd-road-strip .marker.focused')).toHaveLength(0);
    expect(map.focus()).toBeNull();
    expect(scrolled).toHaveBeenCalledTimes(2);

    // One that has cleared since the link was shared: the page says so, and scrolls nowhere.
    expect(page.querySelector('.cleared')).toBeNull();
    await TestBed.inject(Router).navigate([], { fragment: 'incident-GUID_9' });
    fixture.detectChanges();
    const accident = incidents().features[0];
    TestBed.inject(HttpTestingController)
      .expectOne('/api/v1/incidents/GUID_9')
      .flush({
        ...accident,
        id: 'GUID_9',
        properties: {
          ...accident.properties,
          status: 'CLEARED',
          clearedAt: new Date(Date.now() - 40 * 60_000).toISOString(),
        },
      });
    await fixture.whenStable();
    expect(page.querySelector('bd-incident-card.focused')).toBeNull();
    expect(map.focus()).toBeNull();
    expect(scrolled).toHaveBeenCalledTimes(2);
    expect(page.querySelector('.highlight')).toBeNull();
    expect(page.querySelector('.cleared')?.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'La incidencia de este enlace terminó hace 40 min: Accidente, km 30.',
    );

    // Back on one in force, nothing is said of the other; a link to nothing known says nothing.
    await TestBed.inject(Router).navigate([], { fragment: 'incident-GUID_1' });
    await fixture.whenStable();
    expect(page.querySelector('.cleared')).toBeNull();
    await TestBed.inject(Router).navigate([], { fragment: 'incident-GUID_none' });
    fixture.detectChanges();
    TestBed.inject(HttpTestingController)
      .expectOne('/api/v1/incidents/GUID_none')
      .flush({ title: 'Incident not found' }, { status: 404, statusText: 'Not Found' });
    await fixture.whenStable();
    expect(page.querySelector('.cleared')).toBeNull();
  });

  it('leaves out the cameras that have stopped publishing, and says how many', async () => {
    const fixture = await open('ap-68');
    const recent = new Date(Date.now() - 3 * 60_000).toISOString();
    flushAp68([
      camera('Zuia', 31, [-2.8997, 43.0185], '2020-06-01T10:00:00Z'),
      camera('Altube', 40, [-2.88, 42.97], recent),
    ]);
    await TestBed.inject(Router).navigate([], { fragment: 'incident-GUID_1' });
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;

    expect(page.querySelector('#cameras-title')?.textContent).toContain('Cámaras (1)');
    expect(
      [...page.querySelectorAll('bd-camera-grid .name')].map((name) => name.textContent),
    ).toEqual(['Altube']);
    expect(page.querySelector('bd-camera-grid .silent')?.textContent).toContain(
      'Una cámara más no se muestra: lleva más de un día sin imagen.',
    );
    // Zuia's picture of 2020 is no one's nearest camera.
    expect(
      page.querySelector('bd-incident-card.focused .camera')?.getAttribute('aria-label') ?? '',
    ).not.toContain('Zuia');
  });

  it('shows works published once per carriageway as one, which a link to either opens', async () => {
    const fixture = await open('ap-68');
    const accident = incidents().features[0];
    const works = (id: string, direction: string, kmFrom: number, kmTo: number) => ({
      ...accident,
      id,
      properties: {
        ...accident.properties,
        type: 'ROADWORKS' as const,
        detail: 'constructionWork',
        direction,
        travelDirection: 'UNKNOWN' as const,
        kmFrom,
        kmTo,
      },
    });
    flushAp68([], [], {
      type: 'FeatureCollection',
      features: [works('GUID_8', 'ZARAGOZA', 17, 19), works('GUID_7', 'BILBAO', 19, 17)],
    });
    // A link from elsewhere may name the record left out.
    await TestBed.inject(Router).navigate([], { fragment: 'incident-GUID_8' });
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;

    const cards = page.querySelectorAll('bd-incident-card');
    expect(cards).toHaveLength(1);
    expect(cards[0].id).toBe('incident-GUID_7');
    expect(cards[0].textContent).toContain('Ambos sentidos');
    expect(cards[0].classList).toContain('focused');
    expect(page.querySelector('.status')?.textContent).toContain('1 incidencia en vigor');
  });

  it('folds the works past the first cards, and unfolds them for the one a link points at', async () => {
    const fixture = await open('ap-68');
    const published = incidents().features[0];
    // Published an hour ago, whenever the test runs: still news, so before the works.
    const accident = {
      ...published,
      properties: {
        ...published.properties,
        validFrom: new Date(Date.now() - 3600_000).toISOString(),
      },
    };
    const works = Array.from({ length: 9 }, (_, index) => ({
      ...accident,
      id: `WORKS_${index}`,
      properties: {
        ...accident.properties,
        type: 'ROADWORKS' as const,
        detail: 'constructionWork',
        trafficImpact: null,
        kmFrom: 40 + index,
        // The latest come first: WORKS_8 leads the works, WORKS_0 is the last card.
        validFrom: `2026-12-0${index + 1}T08:00:00Z`,
      },
    }));
    flushAp68([], [], { type: 'FeatureCollection', features: [accident, ...works] });
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const cards = () => [...page.querySelectorAll('#now-list bd-incident-card')].map((c) => c.id);
    const more = () => page.querySelector<HTMLButtonElement>('.more-cards');

    // The accident and five works; the other four wait behind the button. All ten still count.
    expect(cards()).toEqual([
      'incident-GUID_1',
      'incident-WORKS_8',
      'incident-WORKS_7',
      'incident-WORKS_6',
      'incident-WORKS_5',
      'incident-WORKS_4',
    ]);
    expect(more()?.textContent).toContain('Ver 4 obras más');
    expect(more()?.getAttribute('aria-expanded')).toBe('false');
    expect(page.querySelector('.status')?.textContent).toContain('10 incidencias en vigor');

    more()!.click();
    await fixture.whenStable();
    expect(cards()).toHaveLength(10);
    expect(more()?.textContent).toContain('Ver menos');
    more()!.click();
    await fixture.whenStable();
    expect(cards()).toHaveLength(6);

    // A link to works that are folded away unfolds them, and the page scrolls to their card.
    await TestBed.inject(Router).navigate([], { fragment: 'incident-WORKS_0' });
    await fixture.whenStable();
    expect(cards()).toHaveLength(10);
    expect(page.querySelector('bd-incident-card.focused')?.id).toBe('incident-WORKS_0');
    expect(scrolled.mock.contexts.at(-1)).toBe(page.querySelector('#incident-WORKS_0'));

    // Folding them again is the reader's choice, which a live update does not undo.
    more()!.click();
    await fixture.whenStable();
    expect(cards()).toHaveLength(6);
  });

  it("lists the road's mountain passes, as the latest bulletin says", async () => {
    const fixture = await open('ap-68');
    flushAp68(
      [],
      [
        {
          id: 'AP-68/Altube',
          name: 'Altube',
          road: 'AP-68',
          province: 'ARABA',
          direction: null,
          cause: 'Nevando',
          cars: 'CHAINS',
          lorries: 'CLOSED',
          articulated: 'CLOSED',
          level: 'T: Cadenas C: Cerrado A: Cerrado',
          reportedAt: new Date(Date.now() - 40 * 60_000).toISOString(),
          longitude: -2.87328,
          latitude: 42.95671,
        },
      ],
    );
    await fixture.whenStable();
    const section = (fixture.nativeElement as HTMLElement)
      .querySelector('#passes-title')
      ?.closest('section');

    expect(section?.textContent).toContain('Altube');
    expect(section?.textContent).toContain(
      'Turismos: cadenas · Camiones: cerrado · Articulados: cerrado',
    );
    expect(section?.textContent).toContain('Nevando');
    expect(section?.textContent).toContain('Boletín de hace 40 min');
  });

  it('answers 404 for a road nothing has been seen on', async () => {
    const fixture = await open('n-240');
    const http = TestBed.inject(HttpTestingController);
    http
      .expectOne('/api/v1/roads/N-240')
      .flush({ title: 'Road not found' }, { status: 404, statusText: 'Not Found' });
    for (const request of http.match(() => true)) {
      request.flush(
        request.request.url.includes('/passes') ? [] : { type: 'FeatureCollection', features: [] },
      );
    }
    await fixture.whenStable();

    expect((fixture.nativeElement as HTMLElement).querySelector('h1')?.textContent).toContain(
      'No tenemos datos de la N-240',
    );
    expect(response.status).toBe(404);
  });
});

function incidents(): FeatureCollectionIncidentProperties {
  const base = {
    detail: 'accident',
    road: 'AP-68',
    kmTo: null,
    direction: 'BILBAO',
    travelDirection: 'DECREASING' as const,
    municipality: 'Zuia',
    province: 'ARABA',
    trafficImpact: 'congested',
    validUntil: null,
    status: 'ACTIVE' as const,
    firstSeenAt: '2026-12-13T08:00:00Z',
    lastSeenAt: '2026-12-13T09:00:00Z',
    clearedAt: null,
    position: null,
    junction: false,
    towns: [],
    provinces: [],
  };
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        id: 'GUID_1',
        geometry: { type: 'Point', coordinates: [-2.8997, 43.0085] },
        properties: {
          ...base,
          type: 'ACCIDENT',
          kmFrom: 30,
          validFrom: '2026-12-13T08:00:00Z',
          upcoming: false,
        },
      },
      {
        type: 'Feature',
        id: 'GUID_2',
        geometry: null,
        properties: {
          ...base,
          type: 'EVENT',
          detail: 'cyclingRace',
          direction: 'ZARAGOZA',
          travelDirection: 'INCREASING' as const,
          kmFrom: 12,
          validFrom: '2026-12-20T08:00:00Z',
          upcoming: true,
        },
      },
    ],
  };
}

function camera(
  name: string,
  km: number,
  at: [number, number],
  imageAt: string | null = null,
): FeatureCollectionCameraProperties['features'][number] {
  return {
    type: 'Feature',
    id: `1:${km}`,
    geometry: { type: 'Point', coordinates: at },
    properties: {
      name,
      road: 'AP-68',
      km,
      address: null,
      sourceId: '1',
      imageAt,
      updatedAt: '2026-12-13T08:00:00Z',
    },
  };
}
