import { Incident, byImportanceAt } from './incidents';
import { Way, concernsWay } from './ways';

/** A stretch of one road; without kilometres it is the whole road. */
export interface Leg {
  road: string;
  from: number | null;
  to: number | null;
  /** The way the visitor goes along it; without one, both. */
  direction?: Way;
}

/**
 * When to be told: ISO weekdays (1 Monday … 7 Sunday) and local times "HH:MM"; a window that ends
 * before it starts runs past midnight.
 */
export interface AlertSchedule {
  days: number[];
  from: string;
  to: string;
  /** Also say when an incident clears. */
  cleared: boolean;
  /** The way back, on the same days; without it, only the hours above are watched. */
  back?: WayBack;
}

/**
 * The hours of the way back. Whoever drives to work towards Bilbao comes home away from it: a road
 * followed one way is watched the other way then, unless told not to. One followed both ways is
 * watched both ways at any hour.
 */
export interface WayBack {
  from: string;
  to: string;
  /** Watch the other way of the roads followed one way. */
  reversed: boolean;
}

export interface LegStatus {
  /** Incidents in force on any of the stretches, most important first. */
  inForce: Incident[];
  /** Works and events announced on them, soonest first. */
  upcoming: Incident[];
}

/**
 * Incidents on a stretch: on its road, within its kilometres and in its way. One published without a
 * kilometre could be anywhere on the road, so it counts; so does one whose way is not known.
 */
export function onLeg(leg: Leg, incident: Incident): boolean {
  const p = incident.properties;
  if (p.road !== leg.road || !concernsWay(incident, leg.direction)) {
    return false;
  }
  if (p.kmFrom === null) {
    return true;
  }
  const low = Math.min(p.kmFrom, p.kmTo ?? p.kmFrom);
  const high = Math.max(p.kmFrom, p.kmTo ?? p.kmFrom);
  return low <= (leg.to ?? Infinity) && high >= (leg.from ?? -Infinity);
}

export function legStatus(
  legs: readonly Leg[],
  inForce: Incident[],
  upcoming: Incident[],
  now = Date.now(),
): LegStatus {
  const on = (incident: Incident) => legs.some((leg) => onLeg(leg, incident));
  return {
    inForce: inForce.filter(on).sort(byImportanceAt(now)),
    upcoming: upcoming.filter(on),
  };
}
