import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { WeatherWarning } from '../api/models';
import { localDay } from '../core/agenda';
import { Formats } from '../core/format';
import { currentLang } from '../core/locale';
import { Now } from '../core/now';
import { basqueList } from '../core/basque';
import {
  WarningGroup,
  causeName,
  groupWarnings,
  severityName,
  warningHours,
  warningPlaces,
} from '../core/weather';
import { Icon } from './icon';
import { IconName } from './icons';

/**
 * Euskalmet's weather warnings as cards: what each is about and its level, where it is for and the
 * day, and the warning in Euskalmet's own words, which say its hours and where exactly. A warning
 * issued alike for several zones is one card. Those words
 * come in Spanish and Basque: a page in English shows the Spanish ones, marked as such.
 */
@Component({
  selector: 'bd-weather-warning-list',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul>
      @for (warning of groups(); track warning.id) {
        <li [attr.data-severity]="warning.severity">
          <bd-icon [name]="icon(warning)" />
          <span class="body">
            <!-- The spaces are kept (&ngsp;) so that the card is read out word by word. -->
            <strong>{{ cause(warning) }}</strong>&ngsp;
            <span class="severity">{{ severity(warning) }}</span>&ngsp;
            <span class="where">{{ zone(warning) }} · {{ day(warning) }}</span
            >&ngsp;
            @if (words(warning); as words) {
              @if (compact()) {
                <details>
                  <summary i18n="@@weather.words">Ver el aviso de Euskalmet</summary>
                  <span class="words" [attr.lang]="wordsLang">{{ words }}</span>
                </details>
              } @else {
                <span class="words" [attr.lang]="wordsLang">{{ words }}</span>
              }
            }
          </span>
        </li>
      }
    </ul>
    <p class="source" i18n="@@weather.source">
      Avisos de Euskalmet, la agencia vasca de meteorología.
    </p>
  `,
  styles: `
    ul {
      display: grid;
      gap: 0.5rem;
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      --warning-color: light-dark(#8a6100, #fbbf24);

      display: flex;
      gap: 0.75rem;
      align-items: flex-start;
      padding: 0.75rem 0.875rem;
      border-radius: 0.75rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-left: 4px solid var(--warning-color);
      background: var(--mat-sys-surface-container-lowest);

      &[data-severity='ORANGE'] {
        --warning-color: light-dark(#c2410c, #fb923c);
      }

      &[data-severity='RED'] {
        --warning-color: var(--bd-stopped);
      }
    }

    bd-icon {
      flex: none;
      margin-top: 0.125rem;
      color: var(--warning-color);
    }

    .body {
      display: grid;
      gap: 0.125rem;
    }

    .severity {
      color: var(--warning-color);
      font-weight: 600;
    }

    .where,
    .words,
    .source {
      color: var(--mat-sys-on-surface-variant);
    }

    .where {
      font: var(--mat-sys-label-large);
    }

    .words {
      font: var(--mat-sys-body-medium);
    }

    summary {
      width: fit-content;
      padding: 0.25rem 0;
      color: var(--mat-sys-primary);
      font: var(--mat-sys-label-large);
      cursor: pointer;
    }

    details .words {
      display: block;
    }

    .source {
      margin: 0.5rem 0 0;
      font: var(--mat-sys-body-small);
    }
  `,
})
export class WeatherWarningList {
  readonly warnings = input.required<WeatherWarning[]>();
  /**
   * Euskalmet's words folded under each card, for a page where the warnings come before something
   * else: they run to several lines each, and the card already says what, where and when.
   */
  readonly compact = input(false);

  private readonly lang = currentLang();
  private readonly formats = new Formats(this.lang);
  private readonly now = inject(Now);

  /** The language Euskalmet's words are shown in: its Basque on a Basque page, its Spanish elsewhere. */
  protected readonly wordsLang = this.lang === 'eu' ? 'eu' : 'es';

  private readonly today = computed(() => localDay(this.now.value()));

  /** A warning issued alike for several zones is one card, which names them all. */
  protected readonly groups = computed(() => groupWarnings(this.warnings()));

  protected readonly cause = (warning: WarningGroup) => causeName(warning.cause);
  protected readonly severity = (warning: WarningGroup) => severityName(warning.severity);

  /** "Todo Euskadi", "Bizkaia y Gipuzkoa", "Costa de Bizkaia". */
  protected zone(warning: WarningGroup): string {
    const places = warningPlaces(warning.zones);
    return this.lang === 'eu'
      ? basqueList(places)
      : new Intl.ListFormat(this.lang, { type: 'conjunction' }).format(places);
  }

  protected words(warning: WarningGroup): string | null {
    return this.lang === 'eu' ? (warning.basque ?? warning.spanish) : warning.spanish;
  }

  /** "Hoy, 06–18 h", "Mañana, todo el día", "domingo, 20 de diciembre": the hours when its words give them. */
  protected day(warning: WarningGroup): string {
    const day = this.dayName(warning);
    const hours = warningHours(warning.spanish);
    if (!hours) {
      return day;
    }
    const when =
      hours.from === 0 && hours.to === 24
        ? $localize`:@@weather.allDay:todo el día`
        : `${pad(hours.from)}–${pad(hours.to)} h`;
    return `${day}, ${when}`;
  }

  private dayName(warning: WarningGroup): string {
    const ahead = Math.round((Date.parse(warning.day) - Date.parse(this.today())) / 86_400_000);
    switch (ahead) {
      case 0:
        return $localize`:@@agenda.today:Hoy`;
      case 1:
        return $localize`:@@agenda.tomorrow:Mañana`;
      default:
        return this.formats.weekDay(warning.day);
    }
  }

  protected icon(warning: WarningGroup): IconName {
    return warning.cause === 'SNOW' || warning.cause === 'FROST' ? 'ac-unit' : 'warning';
  }
}

function pad(hour: number): string {
  return String(hour).padStart(2, '0');
}
