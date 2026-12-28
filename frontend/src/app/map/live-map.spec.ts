import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideApiConfiguration } from '../api/api-configuration';
import {
  FeatureCollectionCameraProperties,
  FeatureCollectionIncidentProperties,
} from '../api/models';
import { LiveMap, closedMarks, drawable } from './live-map';

describe('drawable', () => {
  it('keeps points and short stretches as published', () => {
    const point = { type: 'Point' as const, coordinates: [-2.9, 43.0] };
    const short = {
      type: 'LineString' as const,
      coordinates: [
        [-2.9, 43.0],
        [-2.89, 43.01],
      ],
    };

    expect(drawable(point)).toEqual([point]);
    expect(drawable(short)).toEqual([short]);
  });

  it('draws a long straight stretch as its two ends', () => {
    const long = {
      type: 'LineString' as const,
      coordinates: [
        [-2.2, 43.1],
        [-1.9, 43.3],
      ],
    };

    expect(drawable(long)).toEqual([
      { type: 'Point', coordinates: [-2.2, 43.1] },
      { type: 'Point', coordinates: [-1.9, 43.3] },
    ]);
  });

  it('keeps a long stretch that already follows the road', () => {
    const traced = {
      type: 'LineString' as const,
      coordinates: [
        [-2.2, 43.1],
        [-2.05, 43.2],
        [-1.9, 43.3],
      ],
    };

    expect(drawable(traced)).toEqual([traced]);
  });

  it('has nothing to draw without a position', () => {
    expect(drawable(null)).toEqual([]);
  });
});

describe('closedMarks', () => {
  // The BI-626 closed for roadworks between km 2 and 3 on 19 Dec 2026: one record each way.
  const oneWay = [
    [-2.931711, 43.271494],
    [-2.931912, 43.271747],
    [-2.931995, 43.2719],
    [-2.932063, 43.272267],
    [-2.933124, 43.281009],
  ];
  const line = (coordinates: number[][]) => ({ type: 'LineString' as const, coordinates });

  it('adds the middle of a closed stretch, where its sign goes', () => {
    const [stretch, sign] = closedMarks([
      line([
        [-2.9, 43.0],
        [-2.9, 43.01],
        [-2.9, 43.04],
      ]),
    ]);

    expect(stretch.type).toBe('LineString');
    expect(sign.type).toBe('Point');
    // Half the length, not the middle point of the list.
    expect(sign.coordinates[0]).toBeCloseTo(-2.9, 6);
    expect(sign.coordinates[1]).toBeCloseTo(43.02, 6);
  });

  it('draws both directions of a closed stretch from the same end', () => {
    const there = closedMarks([line(oneWay)]);
    const back = closedMarks([line([...oneWay].reverse())]);

    expect(back).toEqual(there);
    expect(there[0].coordinates).toEqual([...oneWay].reverse());
  });

  it('leaves a closed point where it is', () => {
    const point = { type: 'Point' as const, coordinates: [-2.9262, 43.2769] };

    expect(closedMarks([point])).toEqual([point]);
  });
});

describe('LiveMap legend', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(''),
      ],
    });
  });

  it('tells what the marks mean, with only the kinds of incident on the map', async () => {
    const fixture = TestBed.createComponent(LiveMap);
    fixture.componentRef.setInput('label', 'Mapa');
    fixture.componentRef.setInput('incidents', incidents());
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const toggle = host.querySelector<HTMLButtonElement>('.legend-toggle')!;
    const legend = host.querySelector<HTMLElement>('.legend')!;
    const items = () => [...legend.querySelectorAll('li')].map((item) => item.textContent!.trim());

    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.getAttribute('aria-controls')).toBe(legend.id);
    expect(legend.hidden).toBe(true);

    toggle.click();
    await fixture.whenStable();
    expect(legend.hidden).toBe(false);
    // The breakdown has no position, so it is not on the map; there are no cameras nor a road.
    // Accidents and jams share a colour; the breakdown has no position, so it is not on the map.
    expect(items()).toEqual(['Accidentes y retenciones', 'Obras', 'Tramo afectado']);

    [...host.querySelectorAll<HTMLButtonElement>('.layer')]
      .find((button) => button.textContent!.includes('Obras'))!
      .click();
    await fixture.whenStable();
    expect(items()[0]).toBe('Accidentes y retenciones');
    expect(items()).not.toContain('Obras');

    // Escape closes it wherever the key is pressed: Safari leaves the focus on no button it clicks.
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(legend.hidden).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });

  it('says so when the cameras are switched on and the map is too far out to draw them', async () => {
    const fixture = TestBed.createComponent(LiveMap);
    fixture.componentRef.setInput('label', 'Mapa');
    fixture.componentRef.setInput('cameras', cameras());
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const button = host.querySelector<HTMLButtonElement>('.layer.camera')!;
    const legend = () =>
      [...host.querySelectorAll('.legend li')].map((item) => item.textContent!.trim());

    // Close enough, as a wide map opens: the cameras are drawn and the legend names them.
    expect(host.querySelector('.cameras-far')).toBeNull();
    expect(legend()).toContain('Cámara');

    // Farther out, as a phone's map opens: none is drawn, and the map says why.
    fixture.componentInstance['farOut'].set(true);
    await fixture.whenStable();
    const note = host.querySelector('.cameras-far')!;
    expect(note.textContent?.trim()).toBe('Acerca el mapa para ver las cámaras');
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.getAttribute('aria-describedby')).toBe(note.id);
    expect(legend()).not.toContain('Cámara');

    // Switched off, there is nothing to explain.
    button.click();
    await fixture.whenStable();
    expect(host.querySelector('.cameras-far')).toBeNull();
    expect(button.hasAttribute('aria-describedby')).toBe(false);

    // A road's map draws its cameras however far out it is.
    button.click();
    fixture.componentRef.setInput('fit', 'features');
    await fixture.whenStable();
    expect(host.querySelector('.cameras-far')).toBeNull();
    expect(legend()).toContain('Cámara');
  });

  it('names the lines of the roads the visitor follows while it draws any', async () => {
    const fixture = TestBed.createComponent(LiveMap);
    fixture.componentRef.setInput('label', 'Mapa');
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const legend = () =>
      [...host.querySelectorAll('.legend li')].map((item) => item.textContent!.trim());
    expect(legend()).not.toContain('Tus carreteras');

    fixture.componentRef.setInput('followed', [
      {
        road: 'AP-68',
        ends: 'Bilbao – Zambrana',
        course: {
          type: 'MultiLineString',
          coordinates: [
            [
              [-2.9, 43.2],
              [-2.8, 43.1],
            ],
          ],
        },
      },
    ]);
    await fixture.whenStable();
    expect(legend()).toContain('Tus carreteras');
  });

  it('names the rest of a drive while it draws it', async () => {
    const fixture = TestBed.createComponent(LiveMap);
    fixture.componentRef.setInput('label', 'Mapa');
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const legend = () =>
      [...host.querySelectorAll('.legend li')].map((item) => item.textContent!.trim());
    expect(legend()).not.toContain('Resto del trayecto');

    fixture.componentRef.setInput('rest', {
      type: 'MultiLineString',
      coordinates: [
        [
          [-2.68, 43.17],
          [-2.67, 43.31],
        ],
      ],
    });
    await fixture.whenStable();

    expect(legend()).toContain('Resto del trayecto');
  });

  it('explains the sign of a closed road while one is on the map', async () => {
    const fixture = TestBed.createComponent(LiveMap);
    fixture.componentRef.setInput('label', 'Mapa');
    const some = incidents();
    // Roadworks that let nothing through; a junction's closed slip road leaves the road open.
    Object.assign(some.features[0].properties, { trafficImpact: 'impossible', junction: false });
    Object.assign(some.features[1].properties, { trafficImpact: 'impossible', junction: true });
    fixture.componentRef.setInput('incidents', some);
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    const items = () =>
      [...host.querySelectorAll('.legend li')].map((item) => item.textContent!.trim());

    // The closed roadworks are a point: the sign stands for them, and no amber dot is on the map.
    expect(items()).toEqual(['Accidentes y retenciones', 'Tramo afectado', 'Carretera cortada']);

    // With a stretch, its dashes are amber, and the legend says what amber is.
    some.features[0].geometry = {
      type: 'LineString',
      coordinates: [
        [-2.9, 43.0],
        [-2.89, 43.01],
      ],
    };
    fixture.componentRef.setInput('incidents', { ...some });
    await fixture.whenStable();
    expect(items()).toEqual([
      'Accidentes y retenciones',
      'Obras',
      'Tramo afectado',
      'Carretera cortada',
    ]);

    // Roadworks that close a road are news, as in the page's lists: they stay when roadworks are
    // hidden, and go with the incidents.
    const press = async (name: string) => {
      [...host.querySelectorAll<HTMLButtonElement>('.layer')]
        .find((button) => button.textContent!.includes(name))!
        .click();
      await fixture.whenStable();
    };
    await press('Obras');
    expect(items()).toEqual([
      'Accidentes y retenciones',
      'Obras',
      'Tramo afectado',
      'Carretera cortada',
    ]);

    await press('Incidencias');
    expect(items()).toEqual(['Tramo afectado']);
  });

  it('tells an announced incident apart, and does not call its road closed yet', async () => {
    const fixture = TestBed.createComponent(LiveMap);
    fixture.componentRef.setInput('label', 'Mapa');
    const some = incidents();
    // A race that will close the road tomorrow, put on the map by the page that was opened at it.
    Object.assign(some.features[0].properties, {
      type: 'EVENT',
      trafficImpact: 'impossible',
      junction: false,
      upcoming: true,
    });
    fixture.componentRef.setInput('incidents', some);
    await fixture.whenStable();
    const items = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.legend li')].map(
      (item) => item.textContent!.trim(),
    );

    // Its ring is of the colour of events, which the legend names; the no-entry sign is not there.
    expect(items).toEqual([
      'Accidentes y retenciones',
      'Eventos',
      'Tramo afectado',
      'Programada, aún no ha empezado',
    ]);
  });
});

describe('LiveMap aerial view', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        provideApiConfiguration(''),
      ],
    });
  });

  const map = async () => {
    const fixture = TestBed.createComponent(LiveMap);
    fixture.componentRef.setInput('label', 'Mapa');
    await fixture.whenStable();
    const host = fixture.nativeElement as HTMLElement;
    return {
      fixture,
      button: host.querySelector<HTMLButtonElement>('.aerial-toggle')!,
      credits: () =>
        [...host.querySelectorAll('bd-map-credits p')].map((line) =>
          line.textContent!.replace(/\s+/g, ' ').trim(),
        ),
    };
  };
  const BASE_MAP = 'Mapa de OpenFreeMap © OpenMapTiles, con datos de OpenStreetMap';

  it('is switched on and off with a button, and names whose picture is on the map', async () => {
    const { fixture, button, credits } = await map();

    // As the map opens: no photo, and the base map's credit alone.
    expect(button.textContent?.trim()).toBe('Vista aérea');
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(credits()).toEqual([BASE_MAP]);

    button.click();
    await fixture.whenStable();
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(credits()).toEqual([
      'Ortofoto de geoEuskadi, Eusko Jaurlaritza / Gobierno Vasco.',
      BASE_MAP,
    ]);

    // Farther out than the photo shows from, the picture is the satellite's, and so is the credit.
    fixture.componentInstance['satellite'].set(true);
    await fixture.whenStable();
    expect(credits()).toEqual([
      'Imagen de satélite Sentinel-2 del Instituto Geográfico Nacional, CC BY 4.0 scne.es.',
      BASE_MAP,
    ]);

    button.click();
    await fixture.whenStable();
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(credits()).toEqual([BASE_MAP]);
  });

  it('is one choice for every map of the visit, with or without the buttons of the marks', async () => {
    const first = await map();
    first.button.click();
    await first.fixture.whenStable();

    // The next page's map, one with no incidents to show or hide: it opens on the photo.
    const next = TestBed.createComponent(LiveMap);
    next.componentRef.setInput('label', 'Mapa');
    next.componentRef.setInput('layerToggles', false);
    await next.whenStable();
    const host = next.nativeElement as HTMLElement;

    expect(host.querySelector('.layers')).toBeNull();
    expect(host.querySelector('.aerial-toggle')!.getAttribute('aria-pressed')).toBe('true');
    expect(host.querySelector('bd-map-credits')!.textContent).toContain('geoEuskadi');
  });
});

function cameras(): FeatureCollectionCameraProperties {
  return {
    type: 'FeatureCollection',
    features: [
      {
        type: 'Feature',
        id: '1:31',
        geometry: { type: 'Point', coordinates: [-2.8997, 43.0185] },
        properties: {
          name: 'Zuia',
          road: 'AP-68',
          km: 31,
          address: null,
          sourceId: '1',
          imageAt: null,
          updatedAt: '2026-12-13T08:00:00Z',
        },
      },
    ],
  };
}

function incidents(): FeatureCollectionIncidentProperties {
  const feature = (
    id: string,
    type: 'ACCIDENT' | 'ROADWORKS' | 'BREAKDOWN' | 'CONGESTION',
    positioned: boolean,
  ) =>
    ({
      type: 'Feature',
      id,
      geometry: positioned ? { type: 'Point', coordinates: [-2.9, 43.0] } : null,
      properties: { type, road: 'AP-68', kmFrom: 30, kmTo: null },
    }) as unknown as FeatureCollectionIncidentProperties['features'][number];
  return {
    type: 'FeatureCollection',
    features: [
      feature('1', 'ROADWORKS', true),
      feature('2', 'ACCIDENT', true),
      feature('3', 'BREAKDOWN', false),
      feature('4', 'CONGESTION', true),
    ],
  };
}
