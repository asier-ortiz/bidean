import { Incident } from './incidents';
import { decodeWay, encodeWay, wayLabel, waySummary } from './ways';

describe('ways', () => {
  it('names a way after the town at that end of the road', () => {
    const towns = ['Irun', 'Donostia / San Sebastián', 'Galdakao'];

    expect(wayLabel('INCREASING', towns)).toBe('Hacia Galdakao');
    expect(wayLabel('DECREASING', towns)).toBe('Hacia Irun');
  });

  it('falls back on the kilometres when the ends are not known', () => {
    expect(wayLabel('INCREASING', [])).toBe('Km crecientes');
    expect(wayLabel('DECREASING', ['Andoain'])).toBe('Km decrecientes');
  });

  it('counts by kind what each way has ahead, and names what holds it up most', () => {
    const inForce = [
      incident('accident', 'ACCIDENT', 'INCREASING', 'congested'),
      incident('works-up', 'ROADWORKS', 'INCREASING', null),
      incident('works-both', 'ROADWORKS', 'BOTH', null),
      incident('works-unknown', 'ROADWORKS', 'UNKNOWN', 'impossible'),
      incident('breakdown-down', 'BREAKDOWN', 'DECREASING', 'freeFlow'),
    ];

    const up = waySummary(inForce, 'INCREASING');
    // In both ways, or in a way nobody could work out, concerns whoever goes either.
    expect(up.counts).toEqual([
      { type: 'ACCIDENT', count: 1 },
      { type: 'ROADWORKS', count: 3 },
    ]);
    // A closed road before a queue.
    expect(up.worst?.id).toBe('works-unknown');

    const down = waySummary(inForce.slice(0, 3).concat(inForce[4]), 'DECREASING');
    expect(down.counts).toEqual([
      { type: 'BREAKDOWN', count: 1 },
      { type: 'ROADWORKS', count: 1 },
    ]);
    expect(down.worst).toBeNull();
    expect(waySummary([inForce[0]], 'DECREASING')).toEqual({
      way: 'DECREASING',
      counts: [],
      worst: null,
    });
  });

  it('writes ways for links in no language in particular', () => {
    expect(encodeWay('INCREASING')).toBe('up');
    expect(decodeWay('down')).toBe('DECREASING');
    expect(decodeWay(undefined)).toBeUndefined();
  });
});

function incident(
  id: string,
  type: Incident['properties']['type'],
  travelDirection: Incident['properties']['travelDirection'],
  trafficImpact: string | null,
): Incident {
  return {
    type: 'Feature',
    id,
    geometry: null,
    properties: {
      type,
      detail: '',
      road: 'AP-8',
      kmFrom: 10,
      kmTo: null,
      direction: null,
      travelDirection,
      municipality: null,
      province: null,
      trafficImpact,
      validFrom: '2026-12-13T08:00:00Z',
      validUntil: null,
      upcoming: false,
      status: 'ACTIVE',
      firstSeenAt: '2026-12-13T08:00:00Z',
      lastSeenAt: '2026-12-13T09:00:00Z',
      clearedAt: null,
      position: null,
      junction: false,
      towns: [],
      provinces: [],
    },
  };
}
