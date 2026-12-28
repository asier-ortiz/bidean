import {
  DOCUMENT,
  Injectable,
  PLATFORM_ID,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { AlertSchedule, Leg } from './legs';
import { parseRoadCode } from './road-code';
import { Way, WAYS } from './ways';

/** Enough for every road of a daily life; past it, following one more is refused. */
export const MAX_FOLLOWED = 40;
const STORAGE_KEY = 'bidean.roads';

/** The kilometres a road's numbering may reach: beyond them a stored stretch is no stretch. */
const MAX_KM = 1000;

/** A road the visitor follows: the whole of it or the stretch they drive, one way or both. */
export interface FollowedRoad {
  road: string;
  /** The way they go along it; without one, both. */
  way?: Way;
  /**
   * The stretch they drive, by its kilometre points, the lower first; without them, the whole
   * road. A drive looked up between two places gives them: nobody types a kilometre.
   */
  from?: number;
  to?: number;
}

/** A stretch of a road by its kilometre points, the lower first. */
export interface Stretch {
  from: number;
  to: number;
}

interface Stored {
  version: 3;
  roads: FollowedRoad[];
  alert?: AlertSchedule;
}

/** Each road as it is followed: its stretch, or the whole of it, in its way. */
export function followedLegs(roads: readonly FollowedRoad[]): Leg[] {
  return roads.map(({ road, way, from, to }) => ({
    road,
    from: from ?? null,
    to: to ?? null,
    ...(way ? { direction: way } : {}),
  }));
}

/** The stretch a road is followed along; undefined for the whole of it. */
export function stretchOf(followed: FollowedRoad | undefined): Stretch | undefined {
  return followed?.from !== undefined && followed.to !== undefined
    ? { from: followed.from, to: followed.to }
    : undefined;
}

/** Kilometres are told to a tenth: nearer than this, two of them are the same one. */
const SAME_KM = 0.05;

/**
 * Whether what is followed of a road takes in what a drive needs of it: its stretch, in its way. A
 * road followed whole takes in any stretch, and one followed both ways, either.
 */
export function takesIn(followed: FollowedRoad, needed: FollowedRoad): boolean {
  if (followed.way !== undefined && followed.way !== needed.way) {
    return false;
  }
  const has = stretchOf(followed);
  if (!has) {
    return true;
  }
  const needs = stretchOf(needed);
  return needs !== undefined && has.from <= needs.from + SAME_KM && needs.to <= has.to + SAME_KM;
}

/**
 * What is followed of a road and what a drive needs of it, as one: from the lowest kilometre of the
 * two stretches to the highest, the whole road when either is, and both ways unless the two go the
 * same. It adds to what was followed and takes nothing away.
 */
export function widened(followed: FollowedRoad, needed: FollowedRoad): FollowedRoad {
  const has = stretchOf(followed);
  const needs = stretchOf(needed);
  return asFollowed(
    followed.road,
    followed.way !== undefined && followed.way === needed.way ? followed.way : undefined,
    has && needs
      ? { from: Math.min(has.from, needs.from), to: Math.max(has.to, needs.to) }
      : undefined,
  );
}

/** A followed road as it is kept: nothing but what it has, a stretch with its lower kilometre first. */
function asFollowed(
  road: string,
  way: Way | undefined,
  stretch: Stretch | undefined,
): FollowedRoad {
  return {
    road,
    ...(way ? { way } : {}),
    ...(stretch
      ? { from: Math.min(stretch.from, stretch.to), to: Math.max(stretch.from, stretch.to) }
      : {}),
  };
}

/** Two kilometre points that make a stretch, as stored or as the API gives them; else none. */
function asStretch(from: unknown, to: unknown): Stretch | undefined {
  const valid = (km: unknown): km is number =>
    typeof km === 'number' && Number.isFinite(km) && km >= 0 && km <= MAX_KM;
  return valid(from) && valid(to) ? { from, to } : undefined;
}

/**
 * The roads the visitor follows, each one way or both, whole or along the stretch they drive, with
 * one alert schedule for all of them, kept in localStorage and nowhere else. Following is one tap on
 * a road; the way, one more; a stretch comes from a drive looked up between two places. Read after
 * the first render, never during it, so that the server's page hydrates unchanged.
 */
@Injectable({ providedIn: 'root' })
export class FollowedRoads {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly document = inject(DOCUMENT);

  /** In the order they were followed. */
  readonly list = signal<FollowedRoad[]>([]);
  readonly alert = signal<AlertSchedule | undefined>(undefined);
  /** False until the browser has read the stored roads: until then, following is not offered. */
  readonly loaded = signal(false);
  /** Each followed road as its stretch, or the whole of it, in its way: for incidents and alerts. */
  readonly legs = computed(() => followedLegs(this.list()));

  private readonly byCode = computed(
    () => new Map(this.list().map((followed) => [followed.road, followed])),
  );

  constructor() {
    if (!this.browser) {
      return;
    }
    afterNextRender(() => {
      this.load();
      this.loaded.set(true);
    });
    this.document.defaultView?.addEventListener('storage', (event) => {
      if (event.key === STORAGE_KEY) {
        this.load();
      }
    });
  }

  isFollowed(road: string): boolean {
    return this.byCode().has(road);
  }

  /** The way a followed road is followed in; undefined for both, or when it is not followed. */
  wayOf(road: string): Way | undefined {
    return this.byCode().get(road)?.way;
  }

  /** The stretch a followed road is followed along; undefined for the whole of it, or when it is not followed. */
  stretchOf(road: string): Stretch | undefined {
    return stretchOf(this.byCode().get(road));
  }

  /**
   * Follows a road, the whole of it or a stretch. One already followed stays as it is.
   *
   * @returns false when the limit of followed roads has been reached
   */
  follow(road: string, way?: Way, stretch?: Stretch): boolean {
    if (this.isFollowed(road)) {
      return true;
    }
    if (this.list().length >= MAX_FOLLOWED) {
      return false;
    }
    this.write([...this.list(), asFollowed(road, way, stretch)], this.alert());
    return true;
  }

  /**
   * Follows the roads of a drive at once, each as the drive goes along it. One already followed
   * that takes in what the drive needs of it stays as it is; one followed along less, or the other
   * way only, is widened to take it in. A drive adds to what is followed, and takes nothing away.
   *
   * @returns the roads newly followed or widened, in order; fewer than the drive needed when the
   *     limit of followed roads was reached on the way
   */
  followAll(roads: readonly FollowedRoad[]): string[] {
    const list = [...this.list()];
    const changed: string[] = [];
    for (const road of roads) {
      const at = list.findIndex((followed) => followed.road === road.road);
      if (at >= 0) {
        if (!takesIn(list[at], road)) {
          list[at] = widened(list[at], road);
          changed.push(road.road);
        }
      } else if (list.length < MAX_FOLLOWED) {
        list.push(asFollowed(road.road, road.way, stretchOf(road)));
        changed.push(road.road);
      }
    }
    if (changed.length > 0) {
      this.write(list, this.alert());
    }
    return changed;
  }

  unfollow(road: string): void {
    this.write(
      this.list().filter((followed) => followed.road !== road),
      this.alert(),
    );
  }

  /**
   * Puts a road just unfollowed back where it was in the list, in the way it was followed.
   *
   * @returns false when the list has filled up meanwhile
   */
  restore(followed: FollowedRoad, at: number): boolean {
    if (this.isFollowed(followed.road)) {
      return true;
    }
    if (this.list().length >= MAX_FOLLOWED) {
      return false;
    }
    const roads = [...this.list()];
    roads.splice(Math.min(Math.max(at, 0), roads.length), 0, followed);
    this.write(roads, this.alert());
    return true;
  }

  /** Follows a followed road one way, or both (undefined), along the stretch it had. */
  setWay(road: string, way: Way | undefined): void {
    this.write(
      this.list().map((followed) =>
        followed.road === road ? asFollowed(road, way, stretchOf(followed)) : followed,
      ),
      this.alert(),
    );
  }

  /** Follows the whole of a road followed along a stretch, in the way it had. */
  setWhole(road: string): void {
    this.write(
      this.list().map((followed) =>
        followed.road === road ? asFollowed(road, followed.way, undefined) : followed,
      ),
      this.alert(),
    );
  }

  /** The schedule for all followed roads, or none. */
  setAlert(alert: AlertSchedule | undefined): void {
    this.write(this.list(), alert);
  }

  private load(): void {
    const stored = this.read();
    this.list.set(stored?.roads ?? []);
    this.alert.set(stored?.alert);
  }

  /**
   * Version 1 kept bare road codes: each is read as followed both ways. Version 2 knew no
   * stretches: each of its roads is read as followed whole, which is what it was.
   */
  private read(): Stored | null {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as {
        version?: number;
        roads?: unknown[];
        alert?: AlertSchedule;
      } | null;
      if (![1, 2, 3].includes(stored?.version ?? 0) || !Array.isArray(stored?.roads)) {
        return null;
      }
      const seen = new Set<string>();
      const roads: FollowedRoad[] = [];
      for (const entry of stored.roads) {
        const raw = typeof entry === 'string' ? { road: entry } : (entry as Partial<FollowedRoad>);
        const road = typeof raw?.road === 'string' ? parseRoadCode(raw.road) : null;
        if (road && !seen.has(road)) {
          seen.add(road);
          const way = WAYS.find((candidate) => candidate === raw.way);
          roads.push(asFollowed(road, way, asStretch(raw.from, raw.to)));
        }
      }
      return { version: 3, roads: roads.slice(0, MAX_FOLLOWED), alert: stored.alert };
    } catch {
      return null;
    }
  }

  private write(roads: FollowedRoad[], alert: AlertSchedule | undefined): void {
    this.list.set(roads);
    this.alert.set(alert);
    try {
      const stored: Stored = { version: 3, roads, ...(alert ? { alert } : {}) };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // Storage full or disabled: the roads last as long as the page.
    }
  }
}
