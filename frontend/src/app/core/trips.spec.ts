import { Place, TripRoute, TripStretch } from '../api/models';
import {
  drivenLine,
  followable,
  placeFoundBy,
  placeSort,
  placeWhere,
  routeRoads,
  undrawnRoads,
} from './trips';

describe('trips', () => {
  function stretch(
    road: string,
    from: number | null,
    to: number | null,
    direction: TripStretch['direction'],
  ): TripStretch {
    return {
      road,
      from,
      to,
      direction,
      km: from !== null && to !== null ? Math.abs(to - from) : 1,
      line: null,
    };
  }

  function place(
    name: string,
    town: string | null,
    province: Place['province'],
    otherNames: string[] = [],
  ): Place {
    return {
      slug: name.toLowerCase(),
      name,
      otherNames,
      kind: 'VILLAGE',
      town: town ? { slug: town.toLowerCase(), name: town } : null,
      province,
      longitude: -2.7,
      latitude: 43,
    };
  }

  it('follows each road of a drive along its stretch, the lower kilometre first, in its way', () => {
    expect(
      followable([
        stretch('N-622', 3.7, 23.6, 'INCREASING'),
        stretch('AP-68', 35.9, 29.7, 'DECREASING'),
        stretch('A-624', 30.6, 41.6, 'INCREASING'),
      ]),
    ).toEqual([
      { road: 'N-622', way: 'INCREASING', from: 3.7, to: 23.6 },
      { road: 'AP-68', way: 'DECREASING', from: 29.7, to: 35.9 },
      { road: 'A-624', way: 'INCREASING', from: 30.6, to: 41.6 },
    ]);
  });

  it('follows as a whole a road whose kilometres the drive does not tell', () => {
    expect(followable([stretch('N-240', null, null, null)])).toEqual([{ road: 'N-240' }]);
  });

  it('follows once a road the drive leaves and comes back to, from its first kilometre to its last', () => {
    // Towards Laguardia the A-2124 is left for the roads of Treviño and taken again.
    expect(
      followable([
        stretch('A-2124', 2.7, 8.3, 'INCREASING'),
        stretch('A-124', 58.1, 63.9, 'INCREASING'),
        stretch('A-2124', 22.7, 38.8, 'INCREASING'),
      ]),
    ).toEqual([
      { road: 'A-2124', way: 'INCREASING', from: 2.7, to: 38.8 },
      { road: 'A-124', way: 'INCREASING', from: 58.1, to: 63.9 },
    ]);
    // One way and then the other: both. Kilometres known for one part only: the whole road.
    expect(
      followable([
        stretch('BI-30', 14.3, 21, 'INCREASING'),
        stretch('BI-30', 28.1, 25.3, 'DECREASING'),
      ]),
    ).toEqual([{ road: 'BI-30', from: 14.3, to: 28.1 }]);
    expect(
      followable([stretch('N-1', 418, 434, 'INCREASING'), stretch('N-1', null, null, null)]),
    ).toEqual([{ road: 'N-1' }]);
  });

  it('names the roads of a way of making a drive, each once', () => {
    const route: TripRoute = {
      km: 44.4,
      minutes: 47,
      tolls: false,
      otherKm: 18,
      otherRoads: [],
      otherLine: null,
      stretches: [
        stretch('A-2124', 2.7, 8.3, 'INCREASING'),
        stretch('A-2124', 22.7, 38.8, 'INCREASING'),
        stretch('A-124', 58.1, 63.9, 'INCREASING'),
      ],
    };

    expect(routeRoads(route)).toEqual(['A-2124', 'A-124']);
  });

  it('draws what is driven of a road with the lines its stretches come with', () => {
    const route: TripRoute = {
      km: 44.4,
      minutes: 47,
      tolls: false,
      otherKm: 18,
      otherRoads: [],
      otherLine: null,
      stretches: [
        {
          ...stretch('A-2124', 2.7, 8.3, 'INCREASING'),
          line: {
            type: 'MultiLineString',
            coordinates: [
              [
                [-2.67, 42.82],
                [-2.66, 42.78],
              ],
            ],
          },
        },
        stretch('A-124', 58.1, 63.9, 'INCREASING'),
        {
          ...stretch('A-2124', 22.7, 38.8, 'INCREASING'),
          line: {
            type: 'MultiLineString',
            coordinates: [
              [
                [-2.62, 42.66],
                [-2.58, 42.55],
              ],
            ],
          },
        },
      ],
    };

    // The two stretches of the road the drive leaves and comes back to, as two lines of one road.
    expect(drivenLine(route, 'A-2124')).toEqual({
      type: 'MultiLineString',
      coordinates: [
        [
          [-2.67, 42.82],
          [-2.66, 42.78],
        ],
        [
          [-2.62, 42.66],
          [-2.58, 42.55],
        ],
      ],
    });
    expect(drivenLine(route, 'A-124')).toBeNull();
    expect(undrawnRoads(route)).toEqual(['A-124']);
  });

  it('says where a place is by its municipality and its province, to tell it from its namesakes', () => {
    expect(placeWhere(place('Ibarra', 'Orozko', 'BIZKAIA'))).toBe('Orozko, Bizkaia');
    // The place its municipality is named after needs no more than the province.
    expect(placeWhere(place('Ibarra', 'Ibarra', 'GIPUZKOA'))).toBe('Gipuzkoa');
    expect(placeWhere(place('Ibarra', null, null))).toBe('');
  });

  it('says what a place is when it is driven to and not lived in', () => {
    expect(placeSort({ ...place('Bilboko aireportua', 'Loiu', 'BIZKAIA'), kind: 'AIRPORT' })).toBe(
      'Aeropuerto',
    );
    expect(placeSort({ ...place('Jundiz', 'Vitoria-Gasteiz', 'ARABA'), kind: 'INDUSTRIAL' })).toBe(
      'Zona industrial',
    );
    expect(placeSort({ ...place('Gros', 'Donostia', 'GIPUZKOA'), kind: 'SUBURB' })).toBeNull();
    expect(placeSort(place('Ibarra', 'Orozko', 'BIZKAIA'))).toBeNull();
  });

  it('says by which other name a place was found, when it was not by its own', () => {
    const oldTown = place('Zazpikaleak', 'Bilbao', 'BIZKAIA', ['Zazpi Kaleak', 'Casco Viejo']);
    // A word of another name starts with what was typed, whatever its case and accents.
    expect(placeFoundBy(oldTown, 'casco')).toBe('Casco Viejo');
    expect(placeFoundBy(oldTown, 'VIEJO')).toBe('Casco Viejo');
    expect(placeFoundBy(oldTown, 'zazpi k')).toBe('Zazpi Kaleak');
    // Its own name is what was typed: nothing more to say.
    expect(placeFoundBy(oldTown, 'zazpi')).toBeNull();
    expect(placeFoundBy(oldTown, '')).toBeNull();
    // A word for each one typed is enough, whatever lies between them.
    const hospital = place('Gurutzetako Unibertsitate Ospitalea', 'Barakaldo', 'BIZKAIA', [
      'Hospital Universitario de Cruces',
    ]);
    expect(placeFoundBy(hospital, 'hospital cruces')).toBe('Hospital Universitario de Cruces');
    expect(placeFoundBy(hospital, 'ospitalea gurutz')).toBeNull();
    // Either half of a bilingual name is its own.
    expect(
      placeFoundBy(place('Areeta/Las Arenas', 'Getxo', 'BIZKAIA', ['Romo']), 'arenas'),
    ).toBeNull();
  });
});
