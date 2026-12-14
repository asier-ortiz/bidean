import { Incident } from './incidents';

/** One way along a road, by its kilometre points. */
export type Way = 'INCREASING' | 'DECREASING';

export const WAYS: readonly Way[] = ['INCREASING', 'DECREASING'];

/**
 * Whether an incident concerns traffic going one way: all of them do, but those known to concern
 * only the other way. One in both ways, or whose way nobody could work out, may concern anybody.
 */
export function concernsWay(incident: Incident, way: Way | null | undefined): boolean {
  if (!way) {
    return true;
  }
  return (
    incident.properties.travelDirection !== (way === 'INCREASING' ? 'DECREASING' : 'INCREASING')
  );
}

/**
 * "Hacia Irun": a way named after the town at that end of the road (the road's towns come in the
 * order of its kilometres); by its kilometres when the ends are not known.
 */
export function wayLabel(way: Way, towns: readonly string[]): string {
  const end = way === 'INCREASING' ? towns.at(-1) : towns[0];
  if (end && towns.length > 1) {
    return $localize`:@@way.towards:Hacia ${end}:town:`;
  }
  return way === 'INCREASING'
    ? $localize`:@@way.increasing:Km crecientes`
    : $localize`:@@way.decreasing:Km decrecientes`;
}

/** "up" and "down" in shared links, which outlive any language. */
export function encodeWay(way: Way): string {
  return way === 'INCREASING' ? 'up' : 'down';
}

export function decodeWay(text: string | undefined): Way | undefined {
  return text === 'up' ? 'INCREASING' : text === 'down' ? 'DECREASING' : undefined;
}
