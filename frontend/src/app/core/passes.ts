import { MountainPass } from '../api/models';
import { placeName } from './incidents';

export type PassState = MountainPass['cars'];

/** What a pass allows, from least to most restrictive; an unknown state is told in its own words. */
export const PASS_STATES: Record<Exclude<PassState, 'UNKNOWN'>, { label: string; rank: number }> = {
  OPEN: { label: $localize`:@@pass.open:Abierto`, rank: 0 },
  CAUTION: { label: $localize`:@@pass.caution:Precaución`, rank: 1 },
  CHAINS: { label: $localize`:@@pass.chains:Cadenas`, rank: 2 },
  CLOSED: { label: $localize`:@@pass.closed:Cerrado`, rank: 3 },
};

/** Map colours: amber for caution, orange for chains, red for closed. */
export const PASS_COLORS: Record<Exclude<PassState, 'UNKNOWN' | 'OPEN'>, string> = {
  CAUTION: '#f6b400',
  CHAINS: '#ef6c00',
  CLOSED: '#c62828',
};

/** An open pass, on the map of them all: green, and smaller than those that ask something. */
export const PASS_OPEN_COLOR = '#2e7d32';

const VEHICLES = () => ({
  cars: $localize`:@@pass.cars:Turismos`,
  lorries: $localize`:@@pass.lorries:Camiones`,
  articulated: $localize`:@@pass.articulated:Articulados`,
});

function rank(state: PassState): number {
  return state === 'UNKNOWN' ? -1 : PASS_STATES[state].rank;
}

/** The most restrictive state of any class of vehicle. */
export function worstState(
  pass: Pick<MountainPass, 'cars' | 'lorries' | 'articulated'>,
): PassState {
  return [pass.cars, pass.lorries, pass.articulated].reduce((worst, state) =>
    rank(state) > rank(worst) ? state : worst,
  );
}

/** Whether a pass asks anything of a driver: caution, chains, or that they go another way. */
export function restricted(pass: Pick<MountainPass, 'cars' | 'lorries' | 'articulated'>): boolean {
  return rank(worstState(pass)) > PASS_STATES.OPEN.rank;
}

/**
 * "Urkiola", as the Traffic Directorate's page calls it; the bulletin names no pass, so one that
 * page does not list, and OpenStreetMap names none near, goes by its road.
 */
export function passName(pass: Pick<MountainPass, 'name' | 'road' | 'direction'>): string {
  if (pass.name) {
    return pass.name;
  }
  const towards = placeName(pass.direction);
  const road = pass.road ?? '';
  return towards
    ? $localize`:@@pass.unnamedTowards:Puerto de la ${road}:road: hacia ${towards}:town:`
    : $localize`:@@pass.unnamed:Puerto de la ${road}:road:`;
}

/**
 * What it allows, said once when it is the same for every vehicle ("Cerrado"), else per class
 * ("Turismos: cadenas · Camiones: cerrado · Articulados: cerrado").
 */
export function passStates(pass: MountainPass): string {
  const label = (state: PassState) => (state === 'UNKNOWN' ? null : PASS_STATES[state].label);
  if (pass.cars === pass.lorries && pass.lorries === pass.articulated) {
    return label(pass.cars) ?? pass.level;
  }
  if ([pass.cars, pass.lorries, pass.articulated].includes('UNKNOWN')) {
    return pass.level;
  }
  const vehicles = VEHICLES();
  return (['cars', 'lorries', 'articulated'] as const)
    .map((vehicle) => `${vehicles[vehicle]}: ${label(pass[vehicle])!.toLowerCase()}`)
    .join(' · ');
}

const CAUSES: Record<string, string> = {
  nevando: $localize`:@@pass.cause.snowing:Nevando`,
  nieve: $localize`:@@pass.cause.snow:Nieve`,
  'nieve / hielo': $localize`:@@pass.cause.snowIce:Nieve y hielo`,
  hielo: $localize`:@@pass.cause.ice:Hielo`,
  niebla: $localize`:@@pass.cause.fog:Niebla`,
  viento: $localize`:@@pass.cause.wind:Viento`,
};

/** Whether the pass's name, its road's code or the place it leads to holds what was typed, whatever the case or accents. */
export function matchesPass(
  pass: Pick<MountainPass, 'name' | 'road' | 'direction'>,
  typed: string,
): boolean {
  const fold = (text: string) =>
    text
      .normalize('NFD')
      .replace(/\p{M}/gu, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '');
  const wanted = fold(typed);
  return (
    wanted === '' || [passName(pass), pass.road ?? ''].some((text) => fold(text).includes(wanted))
  );
}

/** Why, when the bulletin says: "Nevando". Causes it does not know are shown as published. */
export function passCause(cause: string | null): string | null {
  return cause ? (CAUSES[cause.trim().toLowerCase()] ?? cause) : null;
}
