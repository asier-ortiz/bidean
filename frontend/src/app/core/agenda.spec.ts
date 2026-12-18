import { daysShownFolded, localDay, plannedClosures } from './agenda';
import { Incident } from './incidents';

describe('the agenda of planned closures', () => {
  // A Thursday evening in the Basque Country.
  const now = Date.parse('2026-12-17T21:00:00Z');

  it('lists what will close a road, by the day it starts there', () => {
    const days = plannedClosures(
      [
        closure('sunday', '2026-12-20T06:00:00Z'),
        closure('saturday-late', '2026-12-19T16:30:00Z'),
        closure('saturday-early', '2026-12-19T09:00:00Z'),
        // Half past midnight on Friday in the Basque Country, still Thursday in UTC.
        closure('tonight', '2026-12-17T23:30:00Z'),
        // Works that let traffic through, and a closure already in force, are not planned closures.
        { ...closure('works', '2026-12-19T09:00:00Z'), properties: works() },
        closure('now', '2026-12-17T20:00:00Z', false),
      ],
      now,
    );

    expect(days.map((day) => [day.day, day.ahead, day.closures.map((c) => c.id)])).toEqual([
      ['2026-12-18', 1, ['tonight']],
      ['2026-12-19', 2, ['saturday-early', 'saturday-late']],
      ['2026-12-20', 3, ['sunday']],
    ]);
  });

  it('knows which day it is in the Basque Country', () => {
    expect(localDay(Date.parse('2026-12-17T22:59:00Z'))).toBe('2026-12-17');
    expect(localDay(Date.parse('2026-12-17T23:00:00Z'))).toBe('2026-12-18');
    // Summer time: two hours ahead of UTC.
    expect(localDay(Date.parse('2026-07-01T22:00:00Z'))).toBe('2026-07-02');
  });

  it('folds a long agenda by whole days', () => {
    const day = (name: string, closures: number) => ({
      day: name,
      ahead: 2,
      closures: Array.from({ length: closures }, (_, i) => closure(`${name}-${i}`, name)),
    });

    expect(daysShownFolded([])).toBe(0);
    expect(daysShownFolded([day('a', 3), day('b', 2), day('c', 1)])).toBe(3);
    // Six closures in two days; the two after them are shown too.
    expect(daysShownFolded([day('a', 4), day('b', 2), day('c', 2)])).toBe(3);
    expect(daysShownFolded([day('a', 4), day('b', 2), day('c', 2), day('d', 1)])).toBe(2);
    // A day is never cut in two.
    expect(daysShownFolded([day('a', 9), day('b', 5)])).toBe(1);
  });
});

function works(): Incident['properties'] {
  return { ...closure('', '2026-12-19T09:00:00Z').properties, trafficImpact: null };
}

function closure(id: string, validFrom: string, upcoming = true): Incident {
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
      upcoming,
      status: 'ACTIVE',
      firstSeenAt: '2026-12-15T10:35:00Z',
      lastSeenAt: '2026-12-17T20:55:00Z',
      clearedAt: null,
      position: null,
      junction: false,
      towns: [],
      provinces: [],
    },
  };
}
