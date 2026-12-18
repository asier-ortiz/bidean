import { MountainPass } from '../api/models';
import { matchesPass, passCause, passName, passStates, restricted, worstState } from './passes';

function pass(overrides: Partial<MountainPass>): MountainPass {
  return {
    id: 'BI-623/Urkiola',
    name: 'Urkiola',
    road: 'BI-623',
    province: 'BIZKAIA',
    direction: 'VITORIA-GASTEIZ',
    cause: null,
    cars: 'OPEN',
    lorries: 'OPEN',
    articulated: 'OPEN',
    level: 'T: Abierto C: Abierto A: Abierto',
    reportedAt: '2026-12-17T10:00:00Z',
    longitude: -2.64611,
    latitude: 43.10103,
    ...overrides,
  };
}

describe('mountain passes', () => {
  it('tells an open pass from one that asks something of drivers', () => {
    expect(restricted(pass({}))).toBe(false);
    expect(restricted(pass({ cars: 'CAUTION', lorries: 'CAUTION', articulated: 'CAUTION' }))).toBe(
      true,
    );
    expect(worstState(pass({ cars: 'CHAINS', lorries: 'CLOSED', articulated: 'CLOSED' }))).toBe(
      'CLOSED',
    );
    // Words the bulletin had never used before do not hide what it did say.
    expect(worstState(pass({ cars: 'UNKNOWN', lorries: 'CHAINS', articulated: 'UNKNOWN' }))).toBe(
      'CHAINS',
    );
  });

  it('says what a pass allows once when it is the same for every vehicle', () => {
    expect(passStates(pass({ cars: 'CLOSED', lorries: 'CLOSED', articulated: 'CLOSED' }))).toBe(
      'Cerrado',
    );
    expect(passStates(pass({ cars: 'CHAINS', lorries: 'CLOSED', articulated: 'CLOSED' }))).toBe(
      'Turismos: cadenas · Camiones: cerrado · Articulados: cerrado',
    );
    expect(
      passStates(
        pass({ cars: 'UNKNOWN', lorries: 'OPEN', articulated: 'UNKNOWN', level: 'T: Restringido' }),
      ),
    ).toBe('T: Restringido');
  });

  it('names a pass OpenStreetMap does not after its road and destination', () => {
    expect(passName(pass({}))).toBe('Urkiola');
    expect(passName(pass({ name: null, road: 'BI-3148', direction: 'MORGA' }))).toBe(
      'Puerto de la BI-3148 hacia Morga',
    );
    expect(passName(pass({ name: null, road: 'BI-3148', direction: null }))).toBe(
      'Puerto de la BI-3148',
    );
  });

  it('finds a pass by its name or its road, whatever the case, the accents or the hyphens', () => {
    const orduna = pass({ name: 'Urduñako mendatea/Puerto de Orduña', road: 'A-2625' });

    expect(matchesPass(orduna, 'orduna')).toBe(true);
    expect(matchesPass(orduna, 'URDUÑA')).toBe(true);
    expect(matchesPass(orduna, 'a2625')).toBe(true);
    expect(matchesPass(orduna, 'a-26')).toBe(true);
    expect(matchesPass(orduna, '  ')).toBe(true);
    expect(matchesPass(orduna, 'urkiola')).toBe(false);
    // One the bulletin's page does not list goes by its road, and is found by it.
    expect(matchesPass(pass({ name: null, road: 'BI-3148', direction: 'MORGA' }), 'morga')).toBe(
      true,
    );
  });

  it('says why, when the bulletin does', () => {
    expect(passCause('Nevando')).toBe('Nevando');
    expect(passCause('Nieve / Hielo')).toBe('Nieve y hielo');
    expect(passCause('Granizada')).toBe('Granizada');
    expect(passCause(null)).toBeNull();
  });
});
