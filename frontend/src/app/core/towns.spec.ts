import { TownSummary } from '../api/models';
import { matchTowns, townIndex, townNamed, townSlug } from './towns';

function town(
  slug: string,
  name: string,
  more: Partial<Pick<TownSummary, 'otherNames' | 'aliases' | 'population'>> = {},
): TownSummary {
  return { slug, name, province: 'ARABA', otherNames: [], aliases: [], population: 1000, ...more };
}

const TOWNS: TownSummary[] = [
  town('bilbao', 'Bilbao', { population: 350_975 }),
  town('bidania-goiatz', 'Bidania-Goiatz', { otherNames: ['Bidegoian'], aliases: ['bidegoian'] }),
  town('donostia-san-sebastian', 'Donostia/San Sebastián', {
    aliases: ['san-sebastian', 'donostia'],
    population: 189_507,
  }),
  town('agurain-salvatierra', 'Agurain/Salvatierra', { aliases: ['salvatierra', 'agurain'] }),
  town('legutio', 'Legutio', {
    otherNames: ['Villarreal de Álava', 'Legutiano'],
    aliases: ['villarreal-de-alava', 'legutiano'],
  }),
  town('villabona', 'Villabona', { population: 5_900 }),
  town('itsaso', 'Itsaso'),
];

describe('towns', () => {
  it('writes a name as its slug', () => {
    expect(townSlug('Donostia/San Sebastián')).toBe('donostia-san-sebastian');
    expect(townSlug('Donostia-San Sebastián')).toBe('donostia-san-sebastian');
    expect(townSlug(' ARRASATE / MONDRAGÓN ')).toBe('arrasate-mondragon');
    expect(townSlug('Güeñes')).toBe('guenes');
  });

  it('finds towns by a word of their name, whatever the case and the accents', () => {
    expect(matchTowns(TOWNS, 'SEBASTIAN').map((match) => match.town.slug)).toEqual([
      'donostia-san-sebastian',
    ]);
    expect(matchTowns(TOWNS, 'bi').map((match) => match.town.slug)).toEqual([
      'bilbao',
      'bidania-goiatz',
    ]);
  });

  it('finds a town by a name it had, and says which', () => {
    expect(matchTowns(TOWNS, 'legutiano')).toEqual([
      { town: TOWNS.find((town) => town.slug === 'legutio'), by: 'Legutiano' },
    ]);
  });

  it('puts the towns that go by the name before those that only had it, the largest first', () => {
    // Villabona goes by it; Legutio was Villarreal.
    expect(matchTowns(TOWNS, 'villa').map((match) => [match.town.slug, match.by])).toEqual([
      ['villabona', null],
      ['legutio', 'Villarreal de Álava'],
    ]);
  });

  it('finds a town by another name only from its start', () => {
    // "Álava" is a word of Legutio's old name, and of a dozen others.
    expect(matchTowns(TOWNS, 'alava')).toEqual([]);
    expect(matchTowns(TOWNS, 'villarreal de').map((match) => match.town.slug)).toEqual(['legutio']);
  });

  it('matches nothing with a single letter or with nothing', () => {
    expect(matchTowns(TOWNS, 'b')).toEqual([]);
    expect(matchTowns(TOWNS, '  ')).toEqual([]);
  });

  it('knows the town a name means however it is spelt', () => {
    const index = townIndex(TOWNS);

    expect(townNamed(index, 'Donostia-San Sebastián')?.slug).toBe('donostia-san-sebastian');
    expect(townNamed(index, 'Salvatierra/Agurain')?.slug).toBe('agurain-salvatierra');
    expect(townNamed(index, 'Salvatierra-Agurain')?.slug).toBe('agurain-salvatierra');
    expect(townNamed(index, 'Legutiano')?.slug).toBe('legutio');
  });

  it('means no town by a village, nor by a name two towns share', () => {
    const index = townIndex(TOWNS);

    expect(townNamed(index, 'Ordoñana/Erdoñana')).toBeNull();
    expect(townNamed(index, 'Legutio/Itsaso')).toBeNull();
    // Half a compound name may be a town of its own: both halves must agree.
    expect(townNamed(index, 'Ezkio-Itsaso')).toBeNull();
  });
});
