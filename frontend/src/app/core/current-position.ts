import { DOCUMENT, Injectable, inject, signal } from '@angular/core';
import { LonLat } from './geo';

export type PositionState =
  /** Not asked for yet. */
  | 'idle'
  | 'locating'
  | 'located'
  /** The visitor, or the browser for them, said no. */
  | 'denied'
  /** Asked, but no position came: no signal, location services off, too slow. */
  | 'unavailable'
  /** The browser has no geolocation at all. */
  | 'unsupported';

export interface VisitorPosition {
  at: LonLat;
  /** Metres, as the device reckons it. */
  accuracy: number;
  /** When the device took it, in milliseconds since the epoch. */
  takenAt: number;
}

/** A position this old is taken again when the visitor comes back to a page that needs it. */
const STALE_MS = 5 * 60_000;

/**
 * Where the visitor is, asked for only when they ask for what is near them. The position stays in this
 * tab's memory: it is never stored and never sent; the pages that use it work it out in the browser.
 */
@Injectable({ providedIn: 'root' })
export class CurrentPosition {
  private readonly window = inject(DOCUMENT).defaultView;

  readonly state = signal<PositionState>('idle');
  readonly position = signal<VisitorPosition | null>(null);

  /** Asks the device; a position already known is kept until the new one arrives. */
  locate(): void {
    const geolocation = this.window?.navigator?.geolocation;
    if (!geolocation) {
      this.state.set('unsupported');
      return;
    }
    this.state.set('locating');
    geolocation.getCurrentPosition(
      ({ coords, timestamp }) => {
        this.position.set({
          at: [coords.longitude, coords.latitude],
          accuracy: coords.accuracy,
          takenAt: timestamp,
        });
        this.state.set('located');
      },
      (error) => {
        // A failed refresh keeps the last position on screen, and says so.
        this.state.set(error.code === error.PERMISSION_DENIED ? 'denied' : 'unavailable');
      },
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 60_000 },
    );
  }

  /**
   * Locates without asking when the visitor already allowed it on an earlier visit, so that the page
   * shows what is near at once; otherwise waits for them to ask. A recent position is reused.
   */
  async locateIfAllowed(): Promise<void> {
    const position = this.position();
    if (this.state() === 'locating' || (position && Date.now() - position.takenAt < STALE_MS)) {
      return;
    }
    try {
      const permission = await this.window?.navigator?.permissions?.query({ name: 'geolocation' });
      if (permission?.state === 'granted') {
        this.locate();
      }
    } catch {
      // No Permissions API (older browsers): wait for the visitor to ask.
    }
  }
}
