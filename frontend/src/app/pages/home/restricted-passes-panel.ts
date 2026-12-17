import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { MountainPass } from '../../api/models';
import { PassList } from '../../shared/pass-list';

/** In winter, the mountain passes that ask for caution or chains, or are closed. */
@Component({
  selector: 'bd-restricted-passes-panel',
  imports: [PassList],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'group', 'aria-labelledby': 'passes-title' },
  template: `
    <h3 id="passes-title" i18n="@@home.passesTitle">Puertos de montaña</h3>
    <p>
      <ng-container i18n="@@home.passesLead">{count(), plural,
        =1 {Un puerto pide precaución o cadenas, o está cerrado.}
        other {{{count()}} puertos piden precaución o cadenas, o están cerrados.}
      }</ng-container>
    </p>
    <bd-pass-list [passes]="passes()" [showRoad]="true" [linked]="true" />
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.5rem;
      margin-top: 1.25rem;
    }
    h3,
    p {
      margin: 0;
    }
    h3 {
      font: var(--mat-sys-title-medium);
    }
    p {
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class RestrictedPassesPanel {
  readonly passes = input.required<MountainPass[]>();
  protected readonly count = computed(() => this.passes().length);
}
