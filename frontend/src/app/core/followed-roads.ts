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

/** A road the visitor follows, the whole of it, one way or both. */
export interface FollowedRoad {
  road: string;
  /** The way they go along it; without one, both. */
  way?: Way;
}

interface Stored {
  version: 2;
  roads: FollowedRoad[];
  alert?: AlertSchedule;
}

/** The whole of each road, in the way it is followed. */
export function followedLegs(roads: readonly FollowedRoad[]): Leg[] {
  return roads.map(({ road, way }) => ({
    road,
    from: null,
    to: null,
    ...(way ? { direction: way } : {}),
  }));
}

/**
 * The roads the visitor follows, each one way or both, with one alert schedule for all of them, kept
 * in localStorage and nowhere else. Following is one tap on a road; the way, one more. Read after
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
  /** Each followed road as a whole-road stretch in its way, for matching incidents and alerts. */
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

  /** @returns false when the limit of followed roads has been reached */
  follow(road: string, way?: Way): boolean {
    if (this.isFollowed(road)) {
      return true;
    }
    if (this.list().length >= MAX_FOLLOWED) {
      return false;
    }
    this.write([...this.list(), { road, ...(way ? { way } : {}) }], this.alert());
    return true;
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

  /** Follows a followed road one way, or both (undefined). */
  setWay(road: string, way: Way | undefined): void {
    this.write(
      this.list().map((followed) =>
        followed.road === road ? { road, ...(way ? { way } : {}) } : followed,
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

  /** Version 1 kept bare road codes: each is read as followed both ways. */
  private read(): Stored | null {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as {
        version?: number;
        roads?: unknown[];
        alert?: AlertSchedule;
      } | null;
      if ((stored?.version !== 1 && stored?.version !== 2) || !Array.isArray(stored.roads)) {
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
          roads.push({ road, ...(way ? { way } : {}) });
        }
      }
      return { version: 2, roads: roads.slice(0, MAX_FOLLOWED), alert: stored.alert };
    } catch {
      return null;
    }
  }

  private write(roads: FollowedRoad[], alert: AlertSchedule | undefined): void {
    this.list.set(roads);
    this.alert.set(alert);
    try {
      const stored: Stored = { version: 2, roads, ...(alert ? { alert } : {}) };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // Storage full or disabled: the roads last as long as the page.
    }
  }
}
