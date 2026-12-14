import { Incident } from './incidents';
import {
  Trip,
  decodeLeg,
  encodeLeg,
  normaliseLeg,
  onLeg,
  shareParams,
  tripFromParams,
  tripStatus,
} from './trips';

describe('trips', () => {
  it('reads stretches in any spelling, kilometres in order', () => {
    expect(normaliseLeg('ap68', 20, 0)).toEqual({ road: 'AP-68', from: 0, to: 20 });
    expect(normaliseLeg('n 1', null, null)).toEqual({ road: 'N-1', from: null, to: null });
    expect(normaliseLeg('bilbao', 1, 2)).toBeNull();
    expect(normaliseLeg('A-8', -3, Number.NaN)).toEqual({ road: 'A-8', from: null, to: null });
  });

  it('writes stretches the way shared links carry them, and reads them back', () => {
    expect(encodeLeg({ road: 'AP-68', from: 0, to: 20.5 })).toBe('AP-68:0-20.5');
    expect(encodeLeg({ road: 'A-8', from: null, to: null })).toBe('A-8');
    expect(encodeLeg({ road: 'N-1', from: 400, to: null })).toBe('N-1:400-');

    expect(decodeLeg('AP-68:0-20.5')).toEqual({ road: 'AP-68', from: 0, to: 20.5 });
    expect(decodeLeg('a8')).toEqual({ road: 'A-8', from: null, to: null });
    expect(decodeLeg('N-1:400-')).toEqual({ road: 'N-1', from: 400, to: null });
    expect(decodeLeg('nonsense:1-2')).toBeNull();
  });

  it('carries the way of a stretch taken one way in shared links', () => {
    const down = { road: 'AP-68', from: 0, to: 20, direction: 'DECREASING' as const };
    const up = { road: 'A-8', from: null, to: null, direction: 'INCREASING' as const };

    expect(encodeLeg(down)).toBe('AP-68:0-20:down');
    expect(encodeLeg(up)).toBe('A-8::up');
    expect(decodeLeg('AP-68:0-20:down')).toEqual(down);
    expect(decodeLeg('A-8::up')).toEqual(up);
    // A way it does not know is both ways, as in links shared before ways existed.
    expect(decodeLeg('A-8::sideways')).toEqual({ road: 'A-8', from: null, to: null });
  });

  it('opens a shared trip from its link, ignoring what is not a road', () => {
    const trip: Trip = {
      id: 'x',
      name: 'Casa → trabajo',
      legs: [
        { road: 'AP-68', from: 0, to: 20 },
        { road: 'A-8', from: null, to: null },
      ],
    };
    const params = shareParams(trip);

    const opened = tripFromParams(params['n'] as string, [...(params['r'] as string[]), 'oops']);

    expect(opened?.name).toBe('Casa → trabajo');
    expect(opened?.legs).toEqual(trip.legs);
    expect(tripFromParams(null, ['AP-1'])?.name).toBe('AP-1');
    expect(tripFromParams('Nada', ['oops'])).toBeNull();
  });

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

  it('leaves out what only concerns the other way of a stretch taken one way', () => {
    const towardsBilbao = { road: 'AP-68', from: 0, to: 20, direction: 'DECREASING' as const };
    const on = (direction: Incident['properties']['travelDirection']) =>
      onLeg(towardsBilbao, incident('AP-68', 15, null, 'ACCIDENT', direction));

    expect(on('DECREASING')).toBe(true);
    expect(on('INCREASING')).toBe(false);
    expect(on('BOTH')).toBe(true);
    // Nobody could tell its way: it may well be in the way.
    expect(on('UNKNOWN')).toBe(true);
    expect(
      onLeg(
        { road: 'AP-68', from: 0, to: 20 },
        incident('AP-68', 15, null, 'ACCIDENT', 'INCREASING'),
      ),
    ).toBe(true);
  });

  it('gathers what is in force and what is coming on any stretch of a trip', () => {
    const trip: Trip = {
      id: 'x',
      name: 'Trip',
      legs: [
        { road: 'AP-68', from: 0, to: 20 },
        { road: 'A-8', from: 120, to: 130 },
      ],
    };
    const accident = incident('A-8', 125, null, 'ACCIDENT');
    const works = incident('AP-68', 5);
    const elsewhere = incident('A-8', 10);
    const planned = incident('AP-68', 15);

    const status = tripStatus(trip, [works, elsewhere, accident], [planned]);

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
    },
  };
}
