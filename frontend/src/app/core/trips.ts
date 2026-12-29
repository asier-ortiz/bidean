import { MultiLineStringGeometry, Place, TripRoute, TripStretch } from '../api/models';
import { FollowedRoad } from './followed-roads';
import { provinceName } from './provinces';
import { fold } from './road-finder';
import { WAYS, Way } from './ways';

/** The way a stretch of a drive is driven, as a followed road keeps it; undefined when it is not told. */
export function stretchWay(stretch: TripStretch): Way | undefined {
  return WAYS.find((way) => way === stretch.direction);
}

/**
 * The roads of a drive as they are followed: one entry a road, in the order they are driven. A road
 * the drive leaves and comes back to is followed from the first kilometre driven to the last, in its
 * way when both stretches go the same; one whose kilometres are not known somewhere on the drive, as
 * a whole.
 */
export function followable(stretches: readonly TripStretch[]): FollowedRoad[] {
  const byRoad = new Map<string, FollowedRoad>();
  for (const stretch of stretches) {
    const way = stretchWay(stretch);
    const range =
      stretch.from !== null && stretch.to !== null
        ? { from: Math.min(stretch.from, stretch.to), to: Math.max(stretch.from, stretch.to) }
        : null;
    const before = byRoad.get(stretch.road);
    if (!before) {
      byRoad.set(stretch.road, { road: stretch.road, ...(way ? { way } : {}), ...(range ?? {}) });
      continue;
    }
    const sameWay = way !== undefined && before.way === way;
    const both =
      range && before.from !== undefined && before.to !== undefined
        ? { from: Math.min(before.from, range.from), to: Math.max(before.to, range.to) }
        : null;
    byRoad.set(stretch.road, {
      road: stretch.road,
      ...(sameWay ? { way } : {}),
      ...(both ?? {}),
    });
  }
  return [...byRoad.values()];
}

/** The roads of a way of making a drive, each once, in the order they are driven. */
export function routeRoads(route: TripRoute): string[] {
  return [...new Set(route.stretches.map((stretch) => stretch.road))];
}

/**
 * What a way of making a drive goes along of one road, as lines to draw: every stretch of it that
 * comes with one; null when none does.
 */
export function drivenLine(route: TripRoute, road: string): MultiLineStringGeometry | null {
  const lines = route.stretches
    .filter((stretch) => stretch.road === road)
    .flatMap((stretch) => stretch.line?.coordinates ?? []);
  return lines.length > 0 ? { type: 'MultiLineString', coordinates: lines } : null;
}

/** The roads of a way of making a drive that come with no line of what is driven. */
export function undrawnRoads(route: TripRoute): string[] {
  return routeRoads(route).filter((road) => drivenLine(route, road) === null);
}

/**
 * Where a place is, to tell it from another of its name: its municipality, unless it is the place
 * the municipality is named after, and its province. "Orozko, Bizkaia" for the Ibarra of Orozko;
 * "Gipuzkoa" for the town of Ibarra. Empty where neither is known.
 */
export function placeWhere(place: Place): string {
  const town = place.town && place.town.name !== place.name ? place.town.name : null;
  const province = place.province ? provinceName(place.province) : null;
  return [town, province].filter((part) => part !== null).join(', ');
}

/**
 * The other name of a place that what was typed finds, when the name it goes by is not what was
 * found. A place is searched by every name it has, and one found by another is shown with it: Casco
 * Viejo under Zazpikaleak, the old town of Bilbao. Null when its own name is what was typed, or
 * nothing was. Found as the API finds: a word of the name starts with what was typed, or one does
 * with each word typed, whatever the case and accents.
 */
export function placeFoundBy(place: Place, typed: string): string | null {
  const start = searched(typed);
  if (!start) {
    return null;
  }
  const typedWords = start.split(' ');
  // A word of the name starts with what was typed, or one does with each word of it.
  const finds = (name: string): boolean => {
    const words = ` ${searched(name)}`;
    return words.includes(` ${start}`) || typedWords.every((word) => words.includes(` ${word}`));
  };
  return finds(place.name) ? null : (place.otherNames.find(finds) ?? null);
}

/**
 * What a place is, where it is somewhere people drive to and nobody lives in: said with where it is,
 * since its name may not say it (Jundiz, Arasur). Null for a city, a town, a village, a hamlet or a
 * district, which their municipality tells apart.
 */
export function placeSort(place: Place): string | null {
  switch (place.kind) {
    case 'AIRPORT':
      return $localize`:@@place.airport:Aeropuerto`;
    case 'HOSPITAL':
      return $localize`:@@place.hospital:Hospital`;
    case 'CAMPUS':
      return $localize`:@@place.campus:Campus universitario`;
    case 'INDUSTRIAL':
      return $localize`:@@place.industrial:Zona industrial`;
    default:
      return null;
  }
}

/** A name as it is searched: its words, in lower case and without accents, a space between them. */
function searched(name: string): string {
  return fold(name)
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}
