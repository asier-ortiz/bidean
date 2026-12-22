import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { WeatherWarning } from '../api/models';
import { localDay } from '../core/agenda';
import { Formats } from '../core/format';
import { currentLang } from '../core/locale';
import { Now } from '../core/now';
import { basqueList } from '../core/basque';
import {
  WarningGroup,
  WarningSeverity,
  causeName,
  groupWarnings,
  severityName,
  warningHours,
  warningPlaces,
} from '../core/weather';
import { Icon } from './icon';
import { IconName } from './icons';

/**
 * Euskalmet's weather warnings as one card: what each is about, where it is for, the day and the
 * hours, a line each. The card's plate says the highest level; a warning of a lower one says its own.
 * A warning issued alike for several zones is one line. Euskalmet's own words, which say where
 * exactly and how much, are folded under the card: they run to several lines, and a card for each
 * warning, its words folded under it, took a phone's screen before the page's own content. Those
 * words come in Spanish and Basque: a page in English shows the Spanish ones, marked as such.
 */
@Component({
  selector: 'bd-weather-warning-list',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="card" [attr.data-severity]="highest()" [class]="levelOf(highest())">
      <!-- Each line says its level to a screen reader; the plate shows it to the eye. -->
      <span class="plate" aria-hidden="true">{{ severity(highest()) }}</span>
      <ul>
        @for (warning of groups(); track warning.id) {
          <li [attr.data-severity]="warning.severity" [class]="levelOf(warning.severity)">
            <bd-icon [name]="icon(warning)" />
            <span class="body">
              <!-- The spaces are kept (&ngsp;) so that the line is read out word by word. -->
              <strong>{{ cause(warning) }}</strong>&ngsp;
              <span class="level" [class.visually-hidden]="warning.severity === highest()">{{
                severity(warning.severity)
              }}</span>&ngsp;
              <span class="where">{{ zone(warning) }} · {{ day(warning) }}</span>
            </span>
          </li>
        }
      </ul>
      @if (worded().length > 0) {
        <details>
          <summary>
            @if (worded().length === 1) {
              <ng-container i18n="@@weather.words">Ver el aviso de Euskalmet</ng-container>
            } @else {
              <ng-container i18n="@@weather.wordsMany">Ver los avisos de Euskalmet</ng-container>
            }
          </summary>
          @for (warning of worded(); track warning.id) {
            <p>
              <strong>{{ cause(warning) }}:</strong>&ngsp;
              <span class="words" [attr.lang]="wordsLang">{{ words(warning) }}</span>
            </p>
          }
        </details>
      }
    </div>
    <p class="source" i18n="@@weather.source">
      Avisos de Euskalmet, la agencia vasca de meteorología.
    </p>
  `,
  styles: `
    /* One card, its plate straddling its top edge: room for half of it above. */
    :host {
      display: block;
      padding-top: 0.7rem;
    }

    .card {
      --warning-color: light-dark(#8a6100, #fbbf24);

      position: relative;
      padding: 0.75rem 0.875rem 0.25rem;
      border-radius: 0.75rem;
      border: 1px solid color-mix(in srgb, var(--warning-color) 60%, var(--mat-sys-outline-variant));
      background: var(--mat-sys-surface-container-lowest);

      &[data-severity='ORANGE'] {
        --warning-color: light-dark(#c2410c, #fb923c);
      }

      &[data-severity='RED'] {
        --warning-color: var(--bd-stopped);
      }
    }

    ul {
      margin: 0;
      padding: 0;
      list-style: none;
    }

    li {
      --warning-color: light-dark(#8a6100, #fbbf24);

      display: flex;
      gap: 0.75rem;
      align-items: flex-start;
      padding: 0.5rem 0;

      &[data-severity='ORANGE'] {
        --warning-color: light-dark(#c2410c, #fb923c);
      }

      &[data-severity='RED'] {
        --warning-color: var(--bd-stopped);
      }
    }

    li + li {
      border-top: 1px solid var(--mat-sys-outline-variant);
    }

    bd-icon {
      flex: none;
      margin-top: 0.125rem;
      color: var(--warning-color);
    }

    .body {
      display: flex;
      flex-wrap: wrap;
      align-items: baseline;
      gap: 0.125rem 0.5rem;
    }

    /* A lower level than the card's, said in its line: the plate's colours, in the line's flow. */
    .level {
      padding: 0 0.45em;
      border-radius: 0.3em;
      background: var(--plate-color);
      color: var(--plate-ink);
      font-family: var(--bd-font-condensed);
      font-weight: 700;
      font-size: 0.8rem;
      letter-spacing: 0.04em;
      text-transform: uppercase;
    }

    .where {
      flex-basis: 100%;
      font: var(--mat-sys-label-large);
    }

    .where,
    .words,
    .source {
      color: var(--mat-sys-on-surface-variant);
    }

    details {
      border-top: 1px solid var(--mat-sys-outline-variant);
    }

    summary {
      width: fit-content;
      /* By its padding: as a flex box it would lose its triangle. */
      padding: max(0.25rem, (var(--bd-target) - 1.25rem) / 2) 0;
      color: var(--mat-sys-primary);
      font: var(--mat-sys-label-large);
      cursor: pointer;
    }

    details p {
      margin: 0 0 0.6rem;
      font: var(--mat-sys-body-medium);
    }

    .source {
      margin: 0.5rem 0 0;
      font: var(--mat-sys-body-small);
    }
  `,
})
export class WeatherWarningList {
  readonly warnings = input.required<WeatherWarning[]>();

  private readonly lang = currentLang();
  private readonly formats = new Formats(this.lang);
  private readonly now = inject(Now);

  /** The language Euskalmet's words are shown in: its Basque on a Basque page, its Spanish elsewhere. */
  protected readonly wordsLang = this.lang === 'eu' ? 'eu' : 'es';

  private readonly today = computed(() => localDay(this.now.value()));

  /** A warning issued alike for several zones is one line, which names them all. */
  protected readonly groups = computed(() => groupWarnings(this.warnings()));
  /** The level the card's plate says: the highest of its warnings. */
  protected readonly highest = computed(() =>
    this.groups().reduce<WarningSeverity>(
      (highest, warning) =>
        SEVERITY_ORDER.indexOf(warning.severity) > SEVERITY_ORDER.indexOf(highest)
          ? warning.severity
          : highest,
      'YELLOW',
    ),
  );
  /** The warnings that come with Euskalmet's own words. */
  protected readonly worded = computed(() =>
    this.groups().filter((warning) => this.words(warning)),
  );

  protected readonly cause = (warning: WarningGroup) => causeName(warning.cause);
  protected readonly severity = (severity: WarningSeverity) => severityName(severity);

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

  /** The colours of a plate of that level. */
  protected levelOf(severity: WarningSeverity): string {
    switch (severity) {
      case 'RED':
        return 'level-severe';
      case 'ORANGE':
        return 'level-serious';
      default:
        return 'level-caution';
    }
  }

  protected icon(warning: WarningGroup): IconName {
    return warning.cause === 'SNOW' || warning.cause === 'FROST' ? 'ac-unit' : 'warning';
  }
}

const SEVERITY_ORDER: readonly WarningSeverity[] = ['YELLOW', 'ORANGE', 'RED'];

function pad(hour: number): string {
  return String(hour).padStart(2, '0');
}
