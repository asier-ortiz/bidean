import {
  Incident,
  byImportanceAt,
  lingers,
  closesRoad,
  directionLabel,
  incidentDetail,
  isNews,
  mergeBothWays,
  placeName,
  shownFolded,
  trafficImpact,
} from './incidents';

/** The order as it stands at 10:00 UTC on 13 Dec 2026, an hour after the tests' latest incident. */
const NOW = Date.parse('2026-12-13T10:00:00Z');
const byImportance = byImportanceAt(NOW);

describe('incident presentation', () => {
  it('writes place names published in capitals in title case', () => {
    expect(placeName('VITORIA-GASTEIZ')).toBe('Vitoria-Gasteiz');
    expect(placeName('MALABRIGO (POR ZALLA)')).toBe('Malabrigo (por Zalla)');
    expect(placeName('KURTXES(BERANGO)')).toBe('Kurtxes (Berango)');
    expect(placeName('Kurtxes(Berango)')).toBe('Kurtxes (Berango)');
    expect(placeName('Donostia-San Sebastián')).toBe('Donostia-San Sebastián');
    expect(placeName('Donostia/San Sebastián')).toBe('Donostia/San Sebastián');
    expect(placeName('Desconocida')).toBeNull();
    expect(placeName('  ')).toBeNull();
  });

  it('names the direction of travel', () => {
    expect(directionLabel('BILBAO')).toBe('Sentido Bilbao');
    expect(directionLabel('AMBOS')).toBe('Ambos sentidos');
    expect(directionLabel(null)).toBeNull();
  });

  it('says what kind of accident it was, when the feed does', () => {
    expect(incidentDetail('rearCollision')).toBe('Colisión por alcance');
    expect(incidentDetail('collisionWithPerson')).toBe('Atropello');
    expect(incidentDetail('vehicleOffRoad')).toBe('Salida de vía');
    // A plain "accident" says no more than its type, which the card then shows.
    expect(incidentDetail('accident')).toBeNull();
  });

  it('says what the road is like, rather than just "the weather"', () => {
    expect(incidentDetail('snowOnTheRoad')).toBe('Nieve en la calzada');
    expect(incidentDetail('icyPatches')).toBe('Placas de hielo');
    expect(incidentDetail('denseFog')).toBe('Niebla densa');
    expect(incidentDetail('petrolOnRoadway')).toBe('Gasolina en la calzada');
    expect(incidentDetail('somethingNew')).toBeNull();
  });

  it('only labels traffic impacts it knows', () => {
    expect(trafficImpact(withImpact('ROADWORKS', 'impossible'))).toBe('Paso cortado');
    expect(trafficImpact(withImpact('ROADWORKS', 'somethingElse'))).toBeNull();
    expect(trafficImpact(withImpact('ROADWORKS', null))).toBeNull();
  });

  // The feed publishes records of traffic not flowing as usual that say it flows freely.
  it('does not say that traffic flows on a record of traffic that does not', () => {
    expect(trafficImpact(withImpact('CONGESTION', 'freeFlow'))).toBeNull();
    expect(trafficImpact(withImpact('CONGESTION', 'congested'))).toBe('Retenciones');
    expect(trafficImpact(withImpact('ACCIDENT', 'freeFlow'))).toBe('Circulación fluida');
    expect(incidentDetail('abnormalTraffic')).toBe('Circulación irregular');
  });

  it('takes roadworks for news only when they close the road', () => {
    expect(isNews(withImpact('ROADWORKS', 'congested'))).toBe(false);
    expect(isNews(withImpact('ROADWORKS', 'impossible'))).toBe(true);
    expect(isNews(withImpact('BREAKDOWN', null))).toBe(true);
  });

  it('does not take a closed slip road for a closed road', () => {
    const closedByWorks = withImpact('ROADWORKS', 'impossible');
    const slipRoad = onJunction(closedByWorks);
    const accident = incident('1', 'ACCIDENT', '2026-12-13T09:00:00Z');

    expect(closesRoad(closedByWorks)).toBe(true);
    expect(closesRoad(slipRoad)).toBe(false);
    expect(isNews(slipRoad)).toBe(false);
    expect([slipRoad, accident].sort(byImportance)[0]).toBe(accident);
    // It still says that nothing gets through: the card names the junction.
    expect(trafficImpact(slipRoad)).toBe('Paso cortado');
  });

  it('keeps works on a junction apart from works on the road at the same kilometre', () => {
    const onTheRoad = incident('1', 'ROADWORKS', '2026-12-13T08:00:00Z');
    const onTheJunction = onJunction(incident('2', 'ROADWORKS', '2026-12-13T08:00:00Z'));

    expect(mergeBothWays([onTheRoad, onTheJunction]).incidents).toHaveLength(2);
  });

  it('shows works published once per carriageway as one, in both ways', () => {
    const each = (
      id: string,
      direction: string,
      travelDirection: Incident['properties']['travelDirection'],
      kmFrom: number,
      kmTo: number,
    ): Incident => {
      const base = incident(id, 'ROADWORKS', '2026-12-17T04:11:21Z');
      return {
        ...base,
        properties: { ...base.properties, direction, travelDirection, kmFrom, kmTo },
      };
    };
    // As published on the BI-626 on 17 Dec 2026: each way from its own start, neither way placed.
    const towardsSondika = each('GUID_818473', 'Sondika', 'UNKNOWN', 2, 3);
    const towardsBilbao = each('GUID_818472', 'Bilbao', 'UNKNOWN', 3, 2);
    const accident = incident('GUID_818500', 'ACCIDENT', '2026-12-17T09:00:00Z');

    const merged = mergeBothWays([towardsSondika, accident, towardsBilbao]);

    // The lower id stands for both, wherever it is shown.
    expect(merged.incidents.map((i) => i.id)).toEqual(['GUID_818500', 'GUID_818472']);
    expect(merged.incidents[1].properties.travelDirection).toBe('BOTH');
    expect(merged.incidents[1].properties.direction).toBe('AMBOS');
    expect(merged.shownAs.get('GUID_818473')).toBe('GUID_818472');
    // Ways that are known have to be opposite.
    expect(
      mergeBothWays([
        each('1', 'Irun', 'DECREASING', 11, 13),
        each('2', 'Muskiz', 'INCREASING', 13, 11),
      ]).incidents,
    ).toHaveLength(1);
  });

  it('takes for one the two records an operator enters one after the other', () => {
    const each = (
      id: string,
      since: string,
      direction: string,
      travelDirection: Incident['properties']['travelDirection'],
      kmFrom: number,
      kmTo: number,
    ): Incident => {
      const base = withImpact('ROADWORKS', 'impossible');
      return {
        ...base,
        id,
        properties: {
          ...base.properties,
          validFrom: since,
          direction,
          travelDirection,
          kmFrom,
          kmTo,
        },
      };
    };
    // The GI-636 closed for works at km 10 to 14 on 18 Dec 2026: 28 seconds and a minute apart.
    const towardsDonostia = each(
      'GUID_824385',
      '2026-12-18T21:05:39Z',
      'DONOSTIA/SAN SEBASTIÁN',
      'DECREASING',
      10,
      14,
    );
    const towardsIrun = each('GUID_824386', '2026-12-18T21:06:07Z', 'IRÚN', 'INCREASING', 14, 10);

    const merged = mergeBothWays([towardsIrun, towardsDonostia]);

    expect(merged.incidents.map((i) => i.id)).toEqual(['GUID_824385']);
    expect(merged.incidents[0].properties.travelDirection).toBe('BOTH');
    expect(merged.shownAs.get('GUID_824386')).toBe('GUID_824385');
    // Works that start a quarter of an hour apart are two works.
    expect(
      mergeBothWays([
        towardsDonostia,
        each('GUID_824390', '2026-12-18T21:21:00Z', 'IRÚN', 'INCREASING', 14, 10),
      ]).incidents,
    ).toHaveLength(2);
    // And three that start together are not told apart: none stands for another.
    expect(
      mergeBothWays([
        towardsDonostia,
        towardsIrun,
        each('GUID_824387', '2026-12-18T21:06:30Z', 'IRÚN', 'INCREASING', 14, 10),
      ]).incidents,
    ).toHaveLength(3);
  });

  it('keeps apart what differs but in its way, goes the same way, or towards the same place', () => {
    const base = incident('1', 'ROADWORKS', '2026-12-17T04:00:00Z');
    const record = (id: string, changes: Partial<Incident['properties']>): Incident => ({
      ...base,
      id,
      properties: {
        ...base.properties,
        direction: 'Irun',
        travelDirection: 'DECREASING',
        ...changes,
      },
    });
    const towardsIrun = record('1', {});

    expect(
      mergeBothWays([
        towardsIrun,
        record('2', {
          direction: 'Muskiz',
          travelDirection: 'INCREASING',
          trafficImpact: 'impossible',
        }),
      ]).incidents,
    ).toHaveLength(2);
    expect(
      mergeBothWays([towardsIrun, record('3', { direction: 'Muskiz' })]).incidents,
    ).toHaveLength(2);
    expect(
      mergeBothWays([
        record('4', { travelDirection: 'UNKNOWN' }),
        record('5', { travelDirection: 'UNKNOWN' }),
      ]).incidents,
    ).toHaveLength(2);
  });

  it('puts accidents before roadworks, and newer before older', () => {
    const works = incident('1', 'ROADWORKS', '2026-12-13T08:00:00Z');
    const oldAccident = incident('2', 'ACCIDENT', '2026-12-13T07:00:00Z');
    const newAccident = incident('3', 'ACCIDENT', '2026-12-13T09:00:00Z');

    expect([works, oldAccident, newAccident].sort(byImportance).map((i) => i.id)).toEqual([
      '3',
      '2',
      '1',
    ]);
  });

  it('puts what holds traffic up before the rest of its type, however recent', () => {
    const flowing = incident('1', 'ROADWORKS', '2026-12-13T09:00:00Z');
    const unsaid = incident('2', 'ROADWORKS', '2026-12-13T08:00:00Z');
    const queues = {
      ...incident('3', 'ROADWORKS', '2026-12-01T08:00:00Z'),
      properties: { ...flowing.properties, trafficImpact: 'congested' },
    };
    flowing.properties.trafficImpact = 'freeFlow';
    const accident = incident('4', 'ACCIDENT', '2026-12-13T07:00:00Z');

    expect([flowing, unsaid, queues, accident].sort(byImportance).map((i) => i.id)).toEqual([
      '4',
      '3',
      '1',
      '2',
    ]);
  });

  it('puts what may be over after what is likely still there, a closed road first all the same', () => {
    const fresh = incident('1', 'BREAKDOWN', '2026-12-13T09:30:00Z');
    // Five hours published: the publisher withdraws some that late, some after the night.
    const old = incident('2', 'ACCIDENT', '2026-12-13T05:00:00Z');
    const works = incident('3', 'ROADWORKS', '2026-12-01T08:00:00Z');
    const closedLong = {
      ...old,
      id: '4',
      properties: { ...old.properties, trafficImpact: 'impossible' },
    };

    expect([old, works, fresh, closedLong].sort(byImportance).map((i) => i.id)).toEqual([
      '4',
      '1',
      '3',
      '2',
    ]);
  });

  it('takes an unplanned incident open for over four hours as possibly over, nothing else', () => {
    const at = (hoursAgo: number) => new Date(NOW - hoursAgo * 3600_000).toISOString();
    const accident = (hoursAgo: number) => incident('1', 'ACCIDENT', at(hoursAgo));

    expect(lingers(accident(3.9), NOW)).toBe(false);
    expect(lingers(accident(4.1), NOW)).toBe(true);
    expect(lingers(incident('2', 'CONGESTION', at(6)), NOW)).toBe(true);
    // Planned, with its end published, not begun, or closing the road: none of those.
    expect(lingers(incident('3', 'ROADWORKS', at(30)), NOW)).toBe(false);
    expect(lingers(incident('4', 'EVENT', at(30)), NOW)).toBe(false);
    const withEnd = accident(6);
    withEnd.properties.validUntil = '2026-12-14T00:00:00Z';
    expect(lingers(withEnd, NOW)).toBe(false);
    const upcoming = accident(6);
    upcoming.properties.upcoming = true;
    expect(lingers(upcoming, NOW)).toBe(false);
    const closing = accident(6);
    closing.properties.trafficImpact = 'impossible';
    expect(lingers(closing, NOW)).toBe(false);
  });

  it('puts a closed road before everything else, whatever closes it', () => {
    const accident = incident('1', 'ACCIDENT', '2026-12-13T09:00:00Z');
    const closedByWorks = withImpact('ROADWORKS', 'impossible');

    expect([accident, closedByWorks].sort(byImportance)[0]).toBe(closedByWorks);
  });

  it('folds a long list past its first six, never what must always show', () => {
    const list = (accidents: number, works: number) => [
      ...Array.from({ length: accidents }, (_, i) => incident(`a${i}`, 'ACCIDENT', '')),
      ...Array.from({ length: works }, (_, i) => incident(`w${i}`, 'ROADWORKS', '')),
    ];

    // Short lists show whole, and so do those that would hide only one or two.
    expect(shownFolded(list(2, 3), isNews)).toBe(5);
    expect(shownFolded(list(2, 6), isNews)).toBe(8);
    // Six show and the rest fold away...
    expect(shownFolded(list(2, 7), isNews)).toBe(6);
    expect(shownFolded(list(1, 20), isNews)).toBe(6);
    // ...unless more than six are news: then all of those show.
    expect(shownFolded(list(9, 5), isNews)).toBe(9);
    expect(shownFolded(list(9, 2), isNews)).toBe(11);
    expect(shownFolded([], isNews)).toBe(0);
  });
});

function onJunction(incident: Incident): Incident {
  return { ...incident, properties: { ...incident.properties, junction: true } };
}

function withImpact(type: Incident['properties']['type'], impact: string | null): Incident {
  const base = incident('impact', type, '2026-12-13T08:00:00Z');
  return { ...base, properties: { ...base.properties, trafficImpact: impact } };
}

function incident(id: string, type: Incident['properties']['type'], validFrom: string): Incident {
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
      travelDirection: 'UNKNOWN',
      municipality: null,
      province: null,
      trafficImpact: null,
      validFrom,
      validUntil: null,
      upcoming: false,
      status: 'ACTIVE',
      firstSeenAt: validFrom,
      lastSeenAt: validFrom,
      clearedAt: null,
      position: null,
      junction: false,
      towns: [],
      provinces: [],
    },
  };
}
