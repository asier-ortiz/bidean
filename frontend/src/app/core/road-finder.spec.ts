import { Road } from '../api/models';
import { fold, matchRoads, roadEnds } from './road-finder';

describe('matchRoads', () => {
  const roads: Road[] = [
    road('A-8', 11_000, ['Galdakao', 'Basauri', 'Bilbao', 'Barakaldo', 'Muskiz']),
    road('AP-1', 8_400, [
      'Ribera Baja/Erribera Beitia',
      'Vitoria-Gasteiz',
      'Arrasate/Mondragón',
      'Eibar',
    ]),
    road('AP-68', 13_000, ['Bilbao', 'Orozko', 'Zambrana']),
    road('BI-631', 2_200, ['Bilbao', 'Derio', 'Mungia', 'Bermeo']),
    road('BI-634', 170, ['Mungia']),
    road('N-1', 14_000, ['Idiazabal', 'Tolosa', 'Donostia-San Sebastián', 'Lasarte-Oria']),
  ];

  function codes(typed: string): string[] {
    return matchRoads(roads, typed).map((match) => match.road.code);
  }

  it('finds roads by the start of their code, in any spelling', () => {
    expect(codes('ap6')).toEqual(['AP-68']);
    expect(codes('n-i')).toEqual(['N-1']);
    expect(codes('bi 63')).toEqual(['BI-631', 'BI-634']);
  });

  it('finds the roads through a town, busiest first, and names it when it is not an end', () => {
    expect(matchRoads(roads, 'mungia')).toEqual([
      { road: roads[3], town: 'Mungia' },
      { road: roads[4], town: null },
    ]);
    expect(codes('bilbao')).toEqual(['AP-68', 'A-8', 'BI-631']);
  });

  it('ignores case and accents, and matches any word of a town’s name', () => {
    expect(codes('MONDRAGON')).toEqual(['AP-1']);
    expect(codes('gasteiz')).toEqual(['AP-1']);
    expect(codes('san sebas')).toEqual(['N-1']);
    expect(codes('donosti')).toEqual(['N-1']);
  });

  it('does not match towns in the middle of a word, or from a single letter', () => {
    expect(codes('basti')).toEqual([]);
    expect(codes('m')).toEqual([]);
  });

  it('lists roads found by code before roads found by town', () => {
    const lettered = [...roads, road('BE-1', 0, []), road('X-1', 50, ['Berango'])];
    // Bermeo, Erribera Beitia and Berango all have a word starting with "be".
    expect(matchRoads(lettered, 'be').map((match) => match.road.code)).toEqual([
      'BE-1',
      'AP-1',
      'BI-631',
      'X-1',
    ]);
  });

  it('matches nothing when nothing is typed', () => {
    expect(codes('  ')).toEqual([]);
  });
});

describe('roadEnds', () => {
  it('names the first and last town, or the only one', () => {
    expect(roadEnds({ towns: ['Bilbao', 'Derio', 'Bermeo'] })).toBe('Bilbao – Bermeo');
    expect(roadEnds({ towns: ['Mungia'] })).toBe('Mungia');
    expect(roadEnds({ towns: [] })).toBeNull();
  });
});

describe('fold', () => {
  it('drops case and accents', () => {
    expect(fold('Oñati')).toBe('onati');
    expect(fold('Güeñes')).toBe('guenes');
  });
});

function road(code: string, pastIncidents: number, towns: string[]): Road {
  return {
    code,
    slug: code.toLowerCase(),
    kmFrom: 0,
    kmTo: 100,
    activeIncidents: 0,
    upcomingIncidents: 0,
    cameras: 0,
    pastIncidents,
    inHistory: true,
    towns,
  };
}
