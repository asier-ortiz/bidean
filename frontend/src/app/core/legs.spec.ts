import { Incident } from './incidents';
import { legStatus, onLeg } from './legs';

describe('legs', () => {
  it('counts an incident on a stretch when their kilometres overlap', () => {
    const leg = { road: 'AP-68', from: 10, to: 20 };

    expect(onLeg(leg, incident('AP-68', 15))).toBe(true);
    expect(onLeg(leg, incident('AP-68', 5, 12))).toBe(true);
    expect(onLeg(leg, incident('AP-68', 25))).toBe(false);
    expect(onLeg(leg, incident('A-8', 15))).toBe(false);
    // Published without a kilometre: it could be anywhere on the road.
    expect(onLeg(leg, incident('AP-68', null))).toBe(true);
    expect(onLeg({ road: 'AP-68', from: null, to: null }, incident('AP-68', 300))).toBe(true);
  });

  it('leaves out what only concerns the other way of a road followed one way', () => {
    const towardsBilbao = { road: 'AP-68', from: null, to: null, direction: 'DECREASING' as const };
    const on = (direction: Incident['properties']['travelDirection']) =>
      onLeg(towardsBilbao, incident('AP-68', 15, null, 'ACCIDENT', direction));

    expect(on('DECREASING')).toBe(true);
    expect(on('INCREASING')).toBe(false);
    expect(on('BOTH')).toBe(true);
    // Nobody could tell its way: it may well be in the way.
    expect(on('UNKNOWN')).toBe(true);
  });

  it('gathers what is in force and what is coming on any stretch, the most important first', () => {
    const legs = [
      { road: 'AP-68', from: null, to: null },
      { road: 'A-8', from: 120, to: 130 },
    ];
    const accident = incident('A-8', 125, null, 'ACCIDENT');
    const works = incident('AP-68', 5);
    const elsewhere = incident('A-8', 10);
    const planned = incident('AP-68', 15);

    // An hour after they were published: the accident is still news, and comes first.
    const status = legStatus(
      legs,
      [works, elsewhere, accident],
      [planned],
      Date.parse('2026-12-13T09:00:00Z'),
    );

    expect(status.inForce).toEqual([accident, works]);
    expect(status.upcoming).toEqual([planned]);
  });
});

let ids = 0;

function incident(
  road: string,
  kmFrom: number | null,
  kmTo: number | null = null,
  type: Incident['properties']['type'] = 'ROADWORKS',
  travelDirection: Incident['properties']['travelDirection'] = 'UNKNOWN',
): Incident {
  return {
    type: 'Feature',
    id: `GUID_${++ids}`,
    geometry: null,
    properties: {
      type,
      detail: '',
      road,
      kmFrom,
      kmTo,
      direction: null,
      travelDirection,
      municipality: null,
      province: null,
      trafficImpact: null,
      validFrom: '2026-12-13T08:00:00Z',
      validUntil: null,
      upcoming: false,
      status: 'ACTIVE',
      firstSeenAt: '2026-12-13T08:00:00Z',
      lastSeenAt: '2026-12-13T08:00:00Z',
      clearedAt: null,
      position: null,
      junction: false,
      towns: [],
      provinces: [],
    },
  };
}
