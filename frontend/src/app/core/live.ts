import {
  ApplicationRef,
  DOCUMENT,
  Injectable,
  PLATFORM_ID,
  effect,
  inject,
  signal,
  untracked,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { Observable, Subject } from 'rxjs';
import { LiveMessage } from '../api/models';
import { live } from '../api/fn/live/live';

export type LiveStatus = 'off' | 'connecting' | 'live' | 'lost';

const KINDS: LiveMessage['kind'][] = [
  'incident-opened',
  'incident-updated',
  'incident-cleared',
  'publication',
];

/** After the browser gives up on a stream, try again this much later. */
const RETRY_AFTER_MS = 15_000;

/**
 * The live stream of incident changes (GET /api/v1/live, server-sent events). It opens once the app
 * is stable in the browser, closes while the tab is hidden and, when it comes back or reconnects,
 * bumps the revision so pages catch up on anything they missed.
 */
@Injectable({ providedIn: 'root' })
export class LiveUpdates {
  private readonly document = inject(DOCUMENT);
  private readonly messageSubject = new Subject<LiveMessage>();
  private source?: EventSource;
  private retry?: ReturnType<typeof setTimeout>;
  private wasOpen = false;

  readonly status = signal<LiveStatus>('off');

  /** Changes whenever what the pages show may be out of date: reload on it. */
  readonly revision = signal(0);

  /** Every message as it arrives, for notices. */
  readonly messages: Observable<LiveMessage> = this.messageSubject.asObservable();

  constructor() {
    if (!isPlatformBrowser(inject(PLATFORM_ID)) || typeof EventSource === 'undefined') {
      return;
    }
    void inject(ApplicationRef)
      .whenStable()
      .then(() => this.connect());
    this.document.addEventListener('visibilitychange', () => {
      if (this.document.visibilityState === 'hidden') {
        this.disconnect();
      } else if (!this.source) {
        this.connect();
      }
    });
  }

  private connect(): void {
    clearTimeout(this.retry);
    this.status.set('connecting');
    const source = new EventSource(live.PATH);
    this.source = source;

    source.onopen = () => {
      this.status.set('live');
      // A reconnection may have missed events: everything shown could be stale.
      if (this.wasOpen) {
        this.revision.update((revision) => revision + 1);
      }
      this.wasOpen = true;
    };
    source.onerror = () => {
      this.status.set('lost');
      if (source.readyState === EventSource.CLOSED) {
        this.disconnect();
        this.status.set('lost');
        this.retry = setTimeout(() => this.connect(), RETRY_AFTER_MS);
      }
    };
    for (const kind of KINDS) {
      source.addEventListener(kind, (event) => this.receive(event as MessageEvent<string>));
    }
  }

  private disconnect(): void {
    clearTimeout(this.retry);
    this.source?.close();
    this.source = undefined;
    this.status.set('off');
  }

  private receive(event: MessageEvent<string>): void {
    let message: LiveMessage;
    try {
      message = JSON.parse(event.data) as LiveMessage;
    } catch {
      return;
    }
    this.messageSubject.next(message);
    if (message.kind === 'publication') {
      this.revision.update((revision) => revision + 1);
    }
  }
}

/**
 * Calls `reload` whenever the live revision changes, but not on the first run: data loaded with the
 * page is current. Call it in an injection context.
 */
export function reloadOnLiveRevision(reload: () => void): void {
  const live = inject(LiveUpdates);
  let first = true;
  effect(() => {
    live.revision();
    if (first) {
      first = false;
      return;
    }
    untracked(reload);
  });
}
