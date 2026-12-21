import { DestroyRef, Injectable, PLATFORM_ID, computed, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { rxResource } from '@angular/core/rxjs-interop';
import { Api } from '../api/api';
import { freshness } from '../api/fn/meta/freshness';
import { reloadOnLiveRevision } from './live';

/**
 * Asked again this often as well as after every publication applied: a publisher that falls silent
 * applies none, and only asking tells that its silence has gone on past the hour.
 */
const ASK_AGAIN_MS = 5 * 60_000;

export interface LiveTraffic {
  /** What the pages show may be out of date: the feed is not being read, or its publisher is silent. */
  stale: boolean;
  /** Read fine, but its publisher has published nothing new for over an hour. */
  silent: boolean;
  /** When what the pages show was published, or else last read. */
  at: string | null;
  /** Since when it may be out of date: its last publication when silent, its last read otherwise. */
  since: string | null;
}

/** How old the live traffic behind the pages is: one request for the footer and the warning above. */
@Injectable({ providedIn: 'root' })
export class TrafficFreshness {
  private readonly api = inject(Api);
  private readonly feeds = rxResource({ stream: () => this.api.invoke(freshness) });

  constructor() {
    reloadOnLiveRevision(() => this.feeds.reload());
    if (isPlatformBrowser(inject(PLATFORM_ID))) {
      const timer = setInterval(() => this.feeds.reload(), ASK_AGAIN_MS);
      inject(DestroyRef).onDestroy(() => clearInterval(timer));
    }
  }

  /** The live DATEX feed's, once known. */
  readonly traffic = computed<LiveTraffic | null>(() => {
    const feeds = this.feeds.hasValue() ? this.feeds.value() : [];
    const feed = feeds.find((f) => f.feed === 'DATEX_SITUATIONS');
    if (!feed) {
      return null;
    }
    return {
      stale: feed.stale,
      silent: feed.silent,
      at: feed.publishedAt ?? feed.lastSuccessAt,
      since: feed.silent ? feed.publishedAt : feed.lastSuccessAt,
    };
  });
}
