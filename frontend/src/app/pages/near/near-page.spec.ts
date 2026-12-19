import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { SwPush } from '@angular/service-worker';
import { provideApiConfiguration } from '../../api/api-configuration';
import {
  FeatureCollectionCameraProperties,
  Geometry,
  Road,
  RoadKilometres,
} from '../../api/models';
import { CurrentPosition } from '../../core/current-position';
import { Incident } from '../../core/incidents';
import { IncidentStore } from '../../core/incident-store';
import { TypicalDurations } from '../../core/typical-durations';
import { NearPage } from './near-page';

describe('NearPage', () => {
  const inForce = [
    incident('crash', 'AP-68', 'ACCIDENT', 12, { type: 'Point', coordinates: [-2.9, 43.005] }),
    // No position: placed along the AP-68, which passes about 1.1 km away at km 10.5.
    incident('works', 'AP-68', 'ROADWORKS', 16, null),
    incident('far', 'A-8', 'ROADWORKS', 100, { type: 'Point', coordinates: [-2.9, 43.3] }),
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(''),
        { provide: SwPush, useValue: { isEnabled: false } },
        {
          provide: IncidentStore,
          useValue: { loaded: () => true, error: () => undefined, inForce: () => inForce },
        },
        { provide: TypicalDurations, useValue: { byType: () => new Map() } },
      ],
    });
  });

  function text(element: Element | null): string {
    return element?.textContent?.replace(/\s+/g, ' ').trim() ?? '';
  }

  it('offers to locate the visitor, and fetches nothing until then', async () => {
    const fixture = TestBed.createComponent(NearPage);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;

    expect(text(page.querySelector('button.locate'))).toBe('Usar mi ubicación');
    expect(text(page.querySelector('.privacy'))).toBe(
      'Bidean no recibe ni guarda tu ubicación: lo que tienes cerca se calcula en este dispositivo. Más sobre la privacidad',
    );
    expect(page.querySelector('.privacy a')?.getAttribute('href')).toBe('/acerca');
    expect(page.querySelector('#near-incidents')).toBeNull();
    // Nothing to search with either, until there is a reason to offer it.
    expect(page.querySelector('bd-search-instead')).toBeNull();
    TestBed.inject(HttpTestingController).verify();
  });

  it('offers the search when the position does not come, which fetches what it searches', async () => {
    const fixture = TestBed.createComponent(NearPage);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;
    const here = TestBed.inject(CurrentPosition);
    const http = TestBed.inject(HttpTestingController);

    // A phone with its location off answers as a browser told no does.
    // The lists it searches are asked for as it shows, and the page is not at rest until they come.
    here.state.set('denied');
    fixture.detectChanges();
    http.expectOne('/api/v1/roads').flush([]);
    http.expectOne('/api/v1/towns').flush([]);
    await fixture.whenStable();
    expect(text(page.querySelector('.problem'))).toBe(
      'Este sitio no tiene permiso para usar tu ubicación. Comprueba que la ubicación del dispositivo está activada y que el navegador se la permite a esta web, y vuelve a intentarlo.',
    );
    expect(text(page.querySelector('bd-search-instead p'))).toBe(
      'Mientras tanto, busca tu localidad o tu carretera:',
    );
    expect(page.querySelector('bd-search-instead input[type=search]')).not.toBeNull();

    // No signal, or a browser that cannot say where it is: the same way out.
    here.state.set('unavailable');
    await fixture.whenStable();
    expect(page.querySelector('bd-search-instead')).not.toBeNull();
    here.state.set('unsupported');
    await fixture.whenStable();
    expect(page.querySelector('bd-search-instead')).not.toBeNull();

    // While it is being looked for there is nothing to make up for yet.
    here.state.set('locating');
    await fixture.whenStable();
    expect(page.querySelector('bd-search-instead')).toBeNull();
    http.verify();
  });

  it('lists what is near, measured on the device, and narrows it with the radius', async () => {
    const here = TestBed.inject(CurrentPosition);
    here.position.set({ at: [-2.9, 43.0], accuracy: 30, takenAt: Date.now() });
    here.state.set('located');
    const fixture = TestBed.createComponent(NearPage);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/roads/kilometre-points').flush(kilometres());
    http.expectOne('/api/v1/cameras').flush(cameras());
    http.expectOne('/api/v1/roads').flush([road('AP-68', ['Bilbao', 'Zambrana'])]);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;

    expect(text(page.querySelector('#near-incidents'))).toBe('Incidencias a menos de 10 km');
    const cards = [...page.querySelectorAll('.incidents bd-incident-card')];
    expect(cards.map((card) => card.id)).toEqual(['incident-crash', 'incident-works']);
    expect(text(cards[0].querySelector('.distance'))).toBe('a 550 m');
    expect(text(cards[1].querySelector('.distance'))).toBe('a unos 6,6 km por la carretera');

    // Read part by part: the template leaves no spaces between elements.
    const rows = [...page.querySelectorAll('.road-list .row')].map((row) =>
      [...row.querySelectorAll('bd-road-badge, .ends, .where > span')].map(text).join(' '),
    );
    // The GI-20 is not in the index: its camera places it.
    expect(rows).toEqual([
      'GI-20 km 3 a 250 m',
      'AP-68 Bilbao – Zambrana km 11 a 1,1 km 2 incidencias',
    ]);
    expect(page.querySelectorAll('bd-camera-grid li')).toHaveLength(1);

    const fiveKm = page.querySelector<HTMLInputElement>('input[type=radio][value="5"]')!;
    fiveKm.click();
    await fixture.whenStable();
    expect(text(page.querySelector('#near-incidents'))).toBe('Incidencias a menos de 5 km');
    expect(page.querySelectorAll('.incidents bd-incident-card')).toHaveLength(1);
  });

  it('says so when the visitor is nowhere near a Basque road', async () => {
    const here = TestBed.inject(CurrentPosition);
    here.position.set({ at: [-3.7, 40.4], accuracy: 30, takenAt: Date.now() });
    here.state.set('located');
    const fixture = TestBed.createComponent(NearPage);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/v1/roads/kilometre-points').flush(kilometres());
    http.expectOne('/api/v1/cameras').flush(cameras());
    http.expectOne('/api/v1/roads').flush([]);
    await fixture.whenStable();
    const page = fixture.nativeElement as HTMLElement;

    expect(text(page.querySelector('.far'))).toContain('Bidean solo cubre Euskadi');
    expect(page.querySelector('#near-incidents')).toBeNull();
  });
});

function kilometres(): RoadKilometres[] {
  return [
    {
      road: 'AP-68',
      points: [
        { km: 10, lon: -2.91, lat: 43.01 },
        { km: 11, lon: -2.89, lat: 43.01 },
      ],
    },
  ];
}

function cameras(): FeatureCollectionCameraProperties {
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        id: '1:1',
        geometry: { type: 'Point', coordinates: [-2.901, 43.002] },
        properties: {
          name: 'Amara',
          road: 'GI-20',
          km: 3,
          address: null,
          sourceId: '1',
          imageAt: null,
          updatedAt: '2026-12-14T08:00:00Z',
        },
      },
    ],
  };
}

function road(code: string, towns: string[]): Road {
  return {
    code,
    slug: code.toLowerCase(),
    kmFrom: 0,
    kmTo: 80,
    activeIncidents: 0,
    upcomingIncidents: 0,
    cameras: 0,
    pastIncidents: 100,
    inHistory: true,
    towns,
  };
}

function incident(
  id: string,
  road: string,
  type: string,
  km: number,
  geometry: Geometry | null,
): Incident {
  return {
    type: 'Feature',
    id,
    geometry,
    properties: {
      type,
      detail: 'unknown',
      road,
      kmFrom: km,
      kmTo: null,
      direction: null,
      municipality: null,
      province: null,
      trafficImpact: null,
      validFrom: '2026-12-14T08:00:00Z',
      validUntil: null,
      upcoming: false,
      status: 'ACTIVE',
      firstSeenAt: '2026-12-14T08:00:00Z',
      lastSeenAt: '2026-12-14T08:00:00Z',
      clearedAt: null,
      position: geometry ? 'PUBLISHED' : 'UNKNOWN',
      junction: false,
      towns: [],
      provinces: [],
    },
  } as unknown as Incident;
}
