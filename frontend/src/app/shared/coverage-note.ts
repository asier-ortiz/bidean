import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Coverage } from '../api/models';
import { Formats } from '../core/format';
import { currentLang } from '../core/locale';

/**
 * Where the history comes from and where it has holes: weeks in which the publisher published
 * nothing are said out loud, so that an empty month is not read as a quiet one.
 */
@Component({
  selector: 'bd-coverage-note',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (coverage(); as coverage) {
      <p>
        <ng-container i18n="@@coverage.source"
          >Fuente: histórico de la Dirección de Tráfico del Gobierno Vasco en Open Data Euskadi,
          desde el {{ date(coverage.firstDay) }}.</ng-container
        >
        @if (gaps().length > 0) {
          {{ ' '
          }}<ng-container i18n="@@coverage.gaps">No publicó nada en estos periodos:</ng-container>
          @for (gap of gaps(); track gap.from; let last = $last) {
            {{ date(gap.from) }}–{{ date(gap.to) }}{{ last ? '.' : ';' }}
          }
        }
      </p>
    }
  `,
  styles: `
    p {
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
    }
  `,
})
export class CoverageNote {
  readonly coverage = input<Coverage | null>(null);
  private readonly formats = new Formats(currentLang());

  /** Gaps of a month or more; shorter ones are within what a reader would expect. */
  protected readonly gaps = computed(() =>
    (this.coverage()?.gaps ?? []).filter((gap) => gap.days >= 30),
  );

  protected date(day: string | null): string {
    return day ? this.formats.fullDate(day) : '—';
  }
}
