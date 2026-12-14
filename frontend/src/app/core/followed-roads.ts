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
import { parseRoadCode } from './road-code';
import { Leg, TripAlert } from './trips';

/** Enough for every road of a daily life; past it, following one more is refused. */
export const MAX_FOLLOWED = 40;
const STORAGE_KEY = 'bidean.roads';

interface Stored {
  version: 1;
  roads: string[];
  alert?: TripAlert;
}

/** The whole of each road: a followed road has no stretch, unlike a trip's legs. */
export function wholeRoads(roads: readonly string[]): Leg[] {
  return roads.map((road) => ({ road, from: null, to: null }));
}

/**
 * The roads the visitor follows, with one alert schedule for all of them, kept in localStorage like
 * the trips. Following is one tap on a road, where a trip needs a name and its stretches; trips stay
 * for journeys over several roads or part of one. Read after the first render, never during it, so
 * that the server's page hydrates unchanged.
 */
@Injectable({ providedIn: 'root' })
export class FollowedRoads {
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly document = inject(DOCUMENT);

  /** In the order they were followed. */
  readonly list = signal<string[]>([]);
  readonly alert = signal<TripAlert | undefined>(undefined);
  /** False until the browser has read the stored roads: until then, following is not offered. */
  readonly loaded = signal(false);

  private readonly codes = computed(() => new Set(this.list()));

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
    return this.codes().has(road);
  }

  /** @returns false when the limit of followed roads has been reached */
  follow(road: string): boolean {
    if (this.isFollowed(road)) {
      return true;
    }
    if (this.list().length >= MAX_FOLLOWED) {
      return false;
    }
    this.write([...this.list(), road], this.alert());
    return true;
  }

  unfollow(road: string): void {
    this.write(
      this.list().filter((followed) => followed !== road),
      this.alert(),
    );
  }

  /** The schedule for all followed roads, or none. */
  setAlert(alert: TripAlert | undefined): void {
    this.write(this.list(), alert);
  }

  private load(): void {
    const stored = this.read();
    this.list.set(stored?.roads ?? []);
    this.alert.set(stored?.alert);
  }

  private read(): Stored | null {
    try {
      const stored = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null') as Stored | null;
      if (stored?.version !== 1 || !Array.isArray(stored.roads)) {
        return null;
      }
      const roads = stored.roads
        .map((road) => (typeof road === 'string' ? parseRoadCode(road) : null))
        .filter((road) => road !== null);
      return { version: 1, roads: [...new Set(roads)].slice(0, MAX_FOLLOWED), alert: stored.alert };
    } catch {
      return null;
    }
  }

  private write(roads: string[], alert: TripAlert | undefined): void {
    this.list.set(roads);
    this.alert.set(alert);
    try {
      const stored: Stored = { version: 1, roads, ...(alert ? { alert } : {}) };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // Storage full or disabled: the roads last as long as the page.
    }
  }
}
