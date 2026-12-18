import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { WeatherWarning } from '../api/models';
import { localDay } from '../core/agenda';
import { Formats } from '../core/format';
import { currentLang } from '../core/locale';
import { Now } from '../core/now';
import { causeName, severityName, zoneName } from '../core/weather';
import { Icon } from './icon';
import { IconName } from './icons';

/**
 * Euskalmet's weather warnings as cards: what each is about and its level, the zone and the day, and
 * the warning in Euskalmet's own words, which say its hours and where within the zone. Those words
 * come in Spanish and Basque: a page in English shows the Spanish ones, marked as such.
 */
@Component({
  selector: 'bd-weather-warning-list',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul>
      @for (warning of warnings(); track warning.id) {
        <li [attr.data-severity]="warning.severity">
          <bd-icon [name]="icon(warning)" />
          <span class="body">
            <!-- The spaces are kept (&ngsp;) so that the card is read out word by word. -->
            <strong>{{ cause(warning) }}</strong>&ngsp;
            <span class="severity">{{ severity(warning) }}</span>&ngsp;
            <span class="where">{{ zone(warning) }} · {{ day(warning) }}</span
            >&ngsp;
            @if (words(warning); as words) {
              <span class="words" [attr.lang]="wordsLang">{{ words }}</span>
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

  protected readonly cause = (warning: WeatherWarning) => causeName(warning.cause);
  protected readonly severity = (warning: WeatherWarning) => severityName(warning.severity);
  protected readonly zone = (warning: WeatherWarning) => zoneName(warning.zone);

  protected words(warning: WeatherWarning): string | null {
    return this.lang === 'eu' ? (warning.basque ?? warning.spanish) : warning.spanish;
  }

  protected day(warning: WeatherWarning): string {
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

  protected icon(warning: WeatherWarning): IconName {
    return warning.cause === 'SNOW' || warning.cause === 'FROST' ? 'ac-unit' : 'warning';
  }
}
