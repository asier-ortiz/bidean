import { TypicalDuration } from '../api/models';
import { Incident } from './incidents';
import { durationOutlook } from './typical-durations';

describe('durationOutlook', () => {
  const breakdowns: TypicalDuration = {
    type: 'BREAKDOWN',
    incidents: 216,
    medianMinutes: 59,
  };

  it('gives the median of its kind, rounded to five minutes', () => {
    expect(durationOutlook(incident('BREAKDOWN'), breakdowns)).toEqual({
      usualMinutes: 60,
      measured: breakdowns,
    });
  });

  it('says nothing when little has been measured', () => {
    expect(durationOutlook(incident('BREAKDOWN'), undefined)).toBeNull();
    expect(durationOutlook(incident('BREAKDOWN'), { ...breakdowns, incidents: 29 })).toBeNull();
  });

  it('says nothing of what is planned, has its end published or has not started', () => {
    const works = { ...breakdowns, type: 'ROADWORKS' as const };
    const events = { ...breakdowns, type: 'EVENT' as const };

    expect(durationOutlook(incident('ROADWORKS'), works)).toBeNull();
    expect(durationOutlook(incident('EVENT'), events)).toBeNull();
    expect(
      durationOutlook(incident('BREAKDOWN', { validUntil: '2026-12-13T12:00:00Z' }), breakdowns),
    ).toBeNull();
    expect(durationOutlook(incident('BREAKDOWN', { upcoming: true }), breakdowns)).toBeNull();
  });
});

function incident(
  type: Incident['properties']['type'],
  properties: Partial<Incident['properties']> = {},
): Incident {
  return {
    type: 'Feature',
    id: 'GUID_1',
    geometry: null,
    properties: {
      type,
      detail: '',
      road: 'AP-8',
      kmFrom: 10,
      kmTo: null,
      direction: null,
      travelDirection: 'UNKNOWN',
      municipality: null,
      province: null,
      trafficImpact: null,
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
      ...properties,
    },
  };
}
