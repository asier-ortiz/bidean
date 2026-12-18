import { TypicalDuration } from '../api/models';
import { Incident } from './incidents';
import { durationOutlook } from './typical-durations';

describe('durationOutlook', () => {
  const started = Date.parse('2026-12-13T08:00:00Z');
  const after = (minutes: number) => started + minutes * 60_000;
  const breakdowns: TypicalDuration = {
    type: 'BREAKDOWN',
    incidents: 216,
    medianMinutes: 59,
    p75Minutes: 93,
  };

  it('gives the median of its kind, rounded to five minutes', () => {
    expect(durationOutlook(incident('BREAKDOWN'), breakdowns, after(20))).toEqual({
      long: false,
      usualMinutes: 60,
      measured: breakdowns,
    });
    // Past the median it is still what its kind usually lasts...
    expect(durationOutlook(incident('BREAKDOWN'), breakdowns, after(80))?.long).toBe(false);
    // ...until three in four of its kind were over.
    expect(durationOutlook(incident('BREAKDOWN'), breakdowns, after(94))?.long).toBe(true);
  });

  it('says nothing when little has been measured', () => {
    expect(durationOutlook(incident('BREAKDOWN'), undefined, after(20))).toBeNull();
    expect(
      durationOutlook(incident('BREAKDOWN'), { ...breakdowns, incidents: 29 }, after(20)),
    ).toBeNull();
  });

  it('says nothing of what is planned, has its end published or has not started', () => {
    const works = { ...breakdowns, type: 'ROADWORKS' as const };
    const events = { ...breakdowns, type: 'EVENT' as const };

    expect(durationOutlook(incident('ROADWORKS'), works, after(20))).toBeNull();
    expect(durationOutlook(incident('EVENT'), events, after(20))).toBeNull();
    expect(
      durationOutlook(incident('BREAKDOWN', { validUntil: '2026-12-13T12:00:00Z' }), breakdowns, 0),
    ).toBeNull();
    expect(
      durationOutlook(incident('BREAKDOWN', { upcoming: true }), breakdowns, after(-60)),
    ).toBeNull();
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
