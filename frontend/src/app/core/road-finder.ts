import { Road } from '../api/models';
import { parseRoadCode, roadQuery } from './road-code';

/** A road that matches what was typed. */
export interface RoadMatch {
  road: Road;
  /**
   * The town the road was found by, when it runs through it between its ends: a town at an end is
   * already in the road's name for its ends. Null when found by code.
   */
  town: string | null;
}

/** Towns are matched from two letters on: one would match half the map. */
const MIN_TOWN_QUERY = 2;

/**
 * Roads whose code starts with what was typed, in catalogue order, then roads that run through a
 * municipality whose name has a word starting with it, busiest in the history first. Case and accents
 * do not count, so `donosti`, `mondragon` and `gasteiz` find Donostia-San Sebastián,
 * Arrasate/Mondragón and Vitoria-Gasteiz. Nothing typed matches nothing.
 */
export function matchRoads(roads: readonly Road[], typed: string): RoadMatch[] {
  const query = typed.trim();
  if (query === '') {
    return [];
  }
  const prefix = roadQuery(query);
  const exact = parseRoadCode(query);
  const byCode = roads.filter((road) => road.code.startsWith(prefix) || road.code === exact);
  const found = new Set(byCode.map((road) => road.code));

  const words = townWords(query);
  const byTown = words
    ? roads
        .filter((road) => !found.has(road.code))
        .map((road) => ({ road, index: road.towns.findIndex((town) => words.test(fold(town))) }))
        .filter(({ index }) => index >= 0)
        .sort((a, b) => b.road.pastIncidents - a.road.pastIncidents)
        .map(({ road, index }) => ({
          road,
          town: index > 0 && index < road.towns.length - 1 ? road.towns[index] : null,
        }))
    : [];
  return [...byCode.map((road) => ({ road, town: null })), ...byTown];
}

/** The towns at either end of a road, `Bilbao – Bermeo`; its only town, or null when none is known. */
export function roadEnds(road: Pick<Road, 'towns'>): string | null {
  const { towns } = road;
  if (towns.length === 0) {
    return null;
  }
  return towns.length === 1 ? towns[0] : `${towns[0]} – ${towns[towns.length - 1]}`;
}

/** Lower case, without accents: `Oñati` is `onati`. */
export function fold(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

/** Matches a folded town name with a word that starts with the query: after a space, hyphen or slash. */
export function townWords(query: string): RegExp | null {
  const folded = fold(query).replace(/\s+/g, ' ');
  if (folded.length < MIN_TOWN_QUERY) {
    return null;
  }
  const escaped = folded.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}`, 'u');
}
