import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Api } from '../api/api';
import { freshness } from '../api/fn/meta/freshness';
import { Formats } from '../core/format';
import { currentLang } from '../core/locale';
import { reloadOnLiveRevision } from '../core/live';
import { Now } from '../core/now';
import { Icon } from './icon';

/** "Traffic updated 3 min ago": how old the data behind the page is, and a warning when stale. */
@Component({
  selector: 'bd-freshness',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (traffic(); as feed) {
      <p [class.stale]="feed.stale">
        <bd-icon [name]="feed.stale ? 'warning' : 'schedule'" />
        @if (feed.stale) {
          <span i18n="@@freshness.stale"
            >La fuente de tráfico no responde: los datos pueden estar desactualizados.</span
          >
        } @else if (feed.at; as at) {
          <span i18n="@@freshness.traffic"
            >Tráfico actualizado {{ formats.relativeTime(at, now.value()) }}</span
          >
        }
      </p>
    }
  `,
  styles: `
    p {
      display: flex;
      align-items: center;
      gap: 0.4rem;
      margin: 0;
    }
    .stale {
      color: var(--mat-sys-error);
      font-weight: 600;
    }
  `,
})
export class Freshness {
  private readonly api = inject(Api);
  protected readonly now = inject(Now);
  protected readonly formats = new Formats(currentLang());

  private readonly feeds = rxResource({ stream: () => this.api.invoke(freshness) });

  constructor() {
    reloadOnLiveRevision(() => this.feeds.reload());
  }

  protected readonly traffic = computed(() => {
    const feeds = this.feeds.hasValue() ? this.feeds.value() : [];
    const feed = feeds.find((f) => f.feed === 'DATEX_SITUATIONS');
    return feed ? { stale: feed.stale, at: feed.publishedAt ?? feed.lastSuccessAt } : null;
  });
}
