import {
  Incident,
  byImportance,
  directionLabel,
  incidentDetail,
  placeName,
  trafficImpact,
} from './incidents';

describe('incident presentation', () => {
  it('writes place names published in capitals in title case', () => {
    expect(placeName('VITORIA-GASTEIZ')).toBe('Vitoria-Gasteiz');
    expect(placeName('MALABRIGO (POR ZALLA)')).toBe('Malabrigo (por Zalla)');
    expect(placeName('Donostia-San Sebastián')).toBe('Donostia-San Sebastián');
    expect(placeName('Desconocida')).toBeNull();
    expect(placeName('  ')).toBeNull();
  });

  it('names the direction of travel', () => {
    expect(directionLabel('BILBAO')).toBe('Sentido Bilbao');
    expect(directionLabel('AMBOS')).toBe('Ambos sentidos');
    expect(directionLabel(null)).toBeNull();
  });

  it('says what the road is like, rather than just "the weather"', () => {
    expect(incidentDetail('snowOnTheRoad')).toBe('Nieve en la calzada');
    expect(incidentDetail('icyPatches')).toBe('Placas de hielo');
    expect(incidentDetail('denseFog')).toBe('Niebla densa');
    expect(incidentDetail('petrolOnRoadway')).toBe('Gasolina en la calzada');
    expect(incidentDetail('somethingNew')).toBeNull();
  });

  it('only labels traffic impacts it knows', () => {
    expect(trafficImpact('impossible')).toBe('Paso cortado');
    expect(trafficImpact('somethingElse')).toBeNull();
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
});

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
    },
  };
}
