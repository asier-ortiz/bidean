import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Formats } from '../core/format';
import { currentLang } from '../core/locale';
import { Now } from '../core/now';
import { TrafficFreshness } from '../core/traffic-freshness';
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
        @if (feed.silent && feed.at) {
          <span i18n="@@freshness.silent"
            >Tráfico actualizado {{ formats.relativeTime(feed.at, now.value()) }}: la fuente oficial
            no publica nada nuevo.</span
          >
        } @else if (feed.stale) {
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
  protected readonly now = inject(Now);
  protected readonly formats = new Formats(currentLang());
  protected readonly traffic = inject(TrafficFreshness).traffic;
}
