import {
  ApplicationRef,
  DestroyRef,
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
import { closeLive } from '../api/fn/live/close-live';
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
 * A random name for one stream, which the server accepts as it is. The page says goodbye under it,
 * and the browser reconnects under it after a cut, taking the place of the stream that was lost.
 */
function streamName(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/**
 * Whether the browser brought this page back with Back or Forward. It may then be showing its own
 * copy of the page, as the server drew it at the time, with the data of that moment inside it.
 */
function broughtBack(document: Document): boolean {
  const [navigation] = document.defaultView?.performance?.getEntriesByType?.('navigation') ?? [];
  return (navigation as PerformanceNavigationTiming | undefined)?.type === 'back_forward';
}

/**
 * The live stream of incident changes (GET /api/v1/live, server-sent events). It opens once the app
 * is stable in the browser, closes while the tab is hidden and, when it comes back or reconnects,
 * bumps the revision so pages catch up on anything they missed.
 *
 * Closing a stream tells the server nothing: it would go on counting it as open until a heartbeat
 * to it failed, up to a minute later. So the page says goodbye whenever it closes one.
 */
@Injectable({ providedIn: 'root' })
export class LiveUpdates {
  private readonly document = inject(DOCUMENT);
  private readonly messageSubject = new Subject<LiveMessage>();
  private source?: EventSource;
  private name?: string;
  private retry?: ReturnType<typeof setTimeout>;
  private wasOpen = false;
  /** The stream failed since it last opened, or before it ever did: the server may have been away. */
  private missed = false;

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
      .then(() => {
        // A page starts from the data the server drew it with, which came inside it (app.config.ts):
        // current, unless the page is a copy the browser kept. Then everything is asked for again.
        if (broughtBack(this.document)) {
          this.catchUp();
        }
        this.connect();
      });
    const onVisibility = () => {
      if (this.document.visibilityState === 'hidden') {
        this.disconnect();
      } else if (!this.source) {
        this.connect();
      }
    };
    this.document.addEventListener('visibilitychange', onVisibility);
    inject(DestroyRef).onDestroy(() => {
      this.document.removeEventListener('visibilitychange', onVisibility);
      this.disconnect();
    });
  }

  /** Has every page ask for its data again: after a reconnection, or when the reader asks to. */
  catchUp(): void {
    this.revision.update((revision) => revision + 1);
  }

  private connect(): void {
    clearTimeout(this.retry);
    this.status.set('connecting');
    // A name of its own for every stream: a goodbye delayed on its way must not end the next one.
    const name = streamName();
    const source = new EventSource(`${live.PATH}?stream=${name}`);
    this.source = source;
    this.name = name;

    source.onopen = () => {
      this.status.set('live');
      // A reconnection may have missed events: everything shown could be stale. And a stream that
      // opens after failing, even for the first time, comes after a spell without the server, in
      // which the page may have loaded with nothing to show: it asks again now.
      if (this.wasOpen || this.missed) {
        this.catchUp();
      }
      this.wasOpen = true;
      this.missed = false;
    };
    source.onerror = () => {
      this.missed = true;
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
    if (this.source && this.name) {
      this.source.close();
      this.sayGoodbye(this.name);
    }
    this.source = undefined;
    this.name = undefined;
    this.status.set('off');
  }

  /**
   * A beacon, because the browser still sends it when the tab is being closed; where there is none,
   * a request the browser is asked to keep alive the same way.
   */
  private sayGoodbye(name: string): void {
    const url = closeLive.PATH.replace('{stream}', name);
    const browser = this.document.defaultView;
    if (!browser?.navigator.sendBeacon?.(url)) {
      void browser?.fetch(url, { method: 'POST', keepalive: true }).catch(() => undefined);
    }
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
