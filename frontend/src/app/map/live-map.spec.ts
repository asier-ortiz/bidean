import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { provideApiConfiguration } from '../api/api-configuration';
import { FeatureCollectionIncidentProperties } from '../api/models';
import { LiveMap, drawable } from './live-map';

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

    toggle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await fixture.whenStable();
    expect(legend.hidden).toBe(true);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
  });
});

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
