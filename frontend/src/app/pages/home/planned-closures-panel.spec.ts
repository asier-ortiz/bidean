import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { plannedClosures } from '../../core/agenda';
import { Incident } from '../../core/incidents';
import { PlannedClosuresPanel } from './planned-closures-panel';

describe('PlannedClosuresPanel', () => {
  // A Thursday evening in the Basque Country.
  const now = Date.parse('2026-12-17T21:00:00Z');

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
  });

  async function create(incidents: Incident[]) {
    const fixture = TestBed.createComponent(PlannedClosuresPanel);
    fixture.componentRef.setInput('days', plannedClosures(incidents, now));
    await fixture.whenStable();
    return { fixture, panel: fixture.nativeElement as HTMLElement };
  }
  const text = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim();

  it('lists the closures by day, each a link to it on its road', async () => {
    const { panel } = await create([
      closure('RACE', '2026-12-19T09:00:00Z', { municipality: 'BILBAO' }),
      closure('NIGHT', '2026-12-17T23:30:00Z', {
        type: 'ROADWORKS',
        detail: 'constructionWork',
        road: 'BI-626',
        kmFrom: 2,
        kmTo: 3,
        direction: 'AMBOS',
        validUntil: '2026-12-18T05:00:00Z',
      }),
      closure('WEEK', '2026-12-21T07:00:00Z', { validUntil: '2026-12-23T17:00:00Z' }),
    ]);

    expect([...panel.querySelectorAll('h3')].map(text)).toEqual([
      'Mañana',
      'sábado, 19 de diciembre',
      'lunes, 21 de diciembre',
    ]);
    const rows = [...panel.querySelectorAll('a')];
    expect(rows.map((row) => row.getAttribute('href'))).toEqual([
      '/carretera/bi-626#incident-NIGHT',
      '/carretera/bi-737#incident-RACE',
      '/carretera/bi-737#incident-WEEK',
    ]);
    // Works through the night, with the time they end; a race, of which only the start is known.
    expect(text(rows[0])).toBe('00:30 BI-626 km 2–3 Obras · Ambos sentidos · hasta las 06:00');
    expect(text(rows[1])).toBe('10:00 BI-737 km 23 Prueba ciclista · Bilbao');
    expect(text(rows[2])).toBe(
      '08:00 BI-737 km 23 Prueba ciclista · Sentido Erandio · hasta el 23 dic',
    );
  });

  it('folds the days past the first six closures, and says how many wait', async () => {
    const on = (day: number, count: number) =>
      Array.from({ length: count }, (_, i) =>
        closure(`D${day}_${i}`, `2026-12-${day}T0${i}:00:00Z`),
      );
    const { fixture, panel } = await create([
      ...on(19, 4),
      ...on(20, 3),
      ...on(21, 2),
      ...on(22, 2),
    ]);
    const more = () => panel.querySelector<HTMLButtonElement>('.more-cards');

    expect(panel.querySelectorAll('h3')).toHaveLength(2);
    expect(panel.querySelectorAll('li')).toHaveLength(7);
    expect(text(more())).toBe('Ver 4 cortes más');

    more()!.click();
    await fixture.whenStable();
    expect(panel.querySelectorAll('li')).toHaveLength(11);
    expect(text(more())).toBe('Ver menos');
  });
});

function closure(
  id: string,
  validFrom: string,
  properties: Partial<Incident['properties']> = {},
): Incident {
  return {
    type: 'Feature',
    id,
    geometry: null,
    properties: {
      type: 'EVENT',
      detail: 'bicycleRace',
      road: 'BI-737',
      kmFrom: 23,
      kmTo: null,
      direction: 'ERANDIO',
      travelDirection: 'UNKNOWN',
      municipality: null,
      province: null,
      trafficImpact: 'impossible',
      validFrom,
      validUntil: validFrom,
      upcoming: true,
      status: 'ACTIVE',
      firstSeenAt: '2026-12-15T10:35:00Z',
      lastSeenAt: '2026-12-17T20:55:00Z',
      clearedAt: null,
      position: null,
      junction: false,
      towns: [],
      provinces: [],
      ...properties,
    },
  };
}
