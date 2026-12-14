import { DOCUMENT, Injectable, PLATFORM_ID, afterNextRender, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Incident, byImportance } from './incidents';
import { parseRoadCode } from './road-code';
import { Way, concernsWay, decodeWay, encodeWay } from './ways';

/** A stretch of one road; without kilometres it is the whole road. */
export interface Leg {
  road: string;
  from: number | null;
  to: number | null;
  /** The way the trip goes along it; without one, both. */
  direction?: Way;
}

/**
 * When to be told about a trip: ISO weekdays (1 Monday … 7 Sunday) and local times "HH:MM"; a window
 * that ends before it starts runs past midnight.
 */
export interface TripAlert {
  days: number[];
  from: string;
  to: string;
  /** Also say when an incident clears. */
  cleared: boolean;
}

/** A journey someone makes often, such as home to work: one or more stretches of road. */
export interface Trip {
  id: string;
  name: string;
  legs: Leg[];
  /** Web Push alerts for this trip, when the visitor turned them on. */
  alert?: TripAlert;
}

export interface TripStatus {
  /** Incidents in force on any of the trip's stretches, most important first. */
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

export function onTrip(trip: Trip, incident: Incident): boolean {
  return trip.legs.some((leg) => onLeg(leg, incident));
}

export function tripStatus(trip: Trip, inForce: Incident[], upcoming: Incident[]): TripStatus {
  return {
    inForce: inForce.filter((incident) => onTrip(trip, incident)).sort(byImportance),
    upcoming: upcoming.filter((incident) => onTrip(trip, incident)),
  };
}

/** A stretch with its kilometres in order; null when the road is not a road code. */
export function normaliseLeg(
  road: string,
  from: number | null,
  to: number | null,
  direction?: Way,
): Leg | null {
  const code = parseRoadCode(road);
  if (!code) {
    return null;
  }
  const valid = (km: number | null) => (km !== null && Number.isFinite(km) && km >= 0 ? km : null);
  let [low, high] = [valid(from), valid(to)];
  if (low !== null && high !== null && low > high) {
    [low, high] = [high, low];
  }
  return direction
    ? { road: code, from: low, to: high, direction }
    : { road: code, from: low, to: high };
}

/**
 * "AP-68:0-20", "A-8" for a whole road, and "AP-68:0-20:down" or "A-8::up" one way: the form used in
 * shared links.
 */
export function encodeLeg(leg: Leg): string {
  const range = leg.from === null && leg.to === null ? '' : `${leg.from ?? ''}-${leg.to ?? ''}`;
  if (leg.direction) {
    return `${leg.road}:${range}:${encodeWay(leg.direction)}`;
  }
  return range ? `${leg.road}:${range}` : leg.road;
}

export function decodeLeg(value: string): Leg | null {
  const [road, range = '', way] = value.split(':');
  const [from = '', to = ''] = range.split('-');
  const number = (text: string) => (text.trim() === '' ? null : Number(text));
  return normaliseLeg(road, number(from), number(to), decodeWay(way));
}

/** Query parameters of a shared trip: `n` its name, one `r` per stretch. */
export function shareParams(trip: Trip): Record<string, string | string[]> {
  return { n: trip.name, r: trip.legs.map(encodeLeg) };
}

/** A trip from a shared link's parameters, or null when they hold no valid stretch. */
export function tripFromParams(name: string | null, legs: string[]): Trip | null {
  const decoded = legs
    .slice(0, MAX_LEGS)
    .map(decodeLeg)
    .filter((leg) => leg !== null);
  if (decoded.length === 0) {
    return null;
  }
  return {
    id: newId(),
    name: (name ?? '').trim().slice(0, MAX_NAME) || defaultName(decoded),
    legs: decoded,
  };
}

export function defaultName(legs: Leg[]): string {
  return legs.map((leg) => leg.road).join(' · ');
}

export function sameLegs(a: Trip, b: Trip): boolean {
  return a.legs.map(encodeLeg).join('|') === b.legs.map(encodeLeg).join('|');
}

export const MAX_LEGS = 8;
export const MAX_NAME = 60;
const MAX_TRIPS = 20;
const STORAGE_KEY = 'bidean.trips';

function newId(): string {
  return typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2);
}

/**
 * The visitor's trips, kept in localStorage and nowhere else. They are read after the first render,
 * never during it: the server cannot know them, and the page it rendered must hydrate unchanged.
 * Other tabs see changes through the storage event.
 */
@Injectable({ providedIn: 'root' })
export class Trips {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly document = inject(DOCUMENT);

  readonly list = signal<Trip[]>([]);
  /** False until the browser has read the stored trips. */
  readonly loaded = signal(false);

  constructor() {
    if (!this.browser) {
      return;
    }
    afterNextRender(() => {
      this.list.set(this.read());
      this.loaded.set(true);
    });
    this.document.defaultView?.addEventListener('storage', (event) => {
      if (event.key === STORAGE_KEY) {
        this.list.set(this.read());
      }
    });
  }

  /** @returns false when the limit of trips has been reached */
  save(trip: Trip): boolean {
    const trips = this.list();
    const index = trips.findIndex((existing) => existing.id === trip.id);
    if (index === -1 && trips.length >= MAX_TRIPS) {
      return false;
    }
    this.write(index === -1 ? [...trips, trip] : trips.map((t, i) => (i === index ? trip : t)));
    return true;
  }

  remove(id: string): void {
    this.write(this.list().filter((trip) => trip.id !== id));
  }

  /** Puts back a trip just removed, where it was. */
  restore(trip: Trip, index: number): void {
    const trips = [...this.list()];
    trips.splice(Math.min(index, trips.length), 0, trip);
    this.write(trips);
  }

  create(name: string, legs: Leg[]): Trip {
    return { id: newId(), name: name.trim().slice(0, MAX_NAME) || defaultName(legs), legs };
  }

  private read(): Trip[] {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as {
        version: number;
        trips: Trip[];
      } | null;
      if (stored?.version !== 1 || !Array.isArray(stored.trips)) {
        return [];
      }
      return stored.trips.filter(
        (trip) => typeof trip.id === 'string' && Array.isArray(trip.legs) && trip.legs.length > 0,
      );
    } catch {
      return [];
    }
  }

  private write(trips: Trip[]): void {
    this.list.set(trips);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, trips }));
    } catch {
      // Storage full or disabled: the trips last as long as the page.
    }
  }
}
