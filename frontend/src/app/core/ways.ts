import { INCIDENT_TYPES, Incident, IncidentType, closesRoad, impactLevel } from './incidents';

/** One way along a road, by its kilometre points. */
export type Way = 'INCREASING' | 'DECREASING';

export const WAYS: readonly Way[] = ['INCREASING', 'DECREASING'];

export function oppositeWay(way: Way): Way {
  return way === 'INCREASING' ? 'DECREASING' : 'INCREASING';
}

/**
 * Whether an incident concerns traffic going one way: all of them do, but those known to concern
 * only the other way. One in both ways, or whose way nobody could work out, may concern anybody.
 */
export function concernsWay(incident: Incident, way: Way | null | undefined): boolean {
  if (!way) {
    return true;
  }
  return incident.properties.travelDirection !== oppositeWay(way);
}

/** What whoever goes one way along a road has ahead. */
export interface WaySummary {
  way: Way;
  /** How many incidents of each kind, the most serious kind first; none when the way is clear. */
  counts: { type: IncidentType; count: number }[];
  /** The incident that holds that way up the most: one that closes it, else one that slows it. */
  worst: Incident | null;
}

/**
 * The incidents in force that concern one way, counted by kind: what tells at a glance which way
 * is in trouble, before choosing one to see only its incidents.
 */
export function waySummary(inForce: readonly Incident[], way: Way): WaySummary {
  const concerned = inForce.filter((incident) => concernsWay(incident, way));
  const counts = new Map<IncidentType, number>();
  for (const incident of concerned) {
    counts.set(incident.properties.type, (counts.get(incident.properties.type) ?? 0) + 1);
  }
  return {
    way,
    counts: [...counts.entries()]
      .map(([type, count]) => ({ type, count }))
      .sort((a, b) => INCIDENT_TYPES[a.type].rank - INCIDENT_TYPES[b.type].rank),
    worst:
      concerned.find(closesRoad) ??
      concerned.find((incident) => impactLevel(incident.properties.trafficImpact) === 'slow') ??
      null,
  };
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
