import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { currentLang, pagePath } from '../core/locale';
import { Icon } from './icon';

/**
 * In winter, how the mountain passes are in a line, which leads to the page of them all: that every
 * one is open is worth a line too, to someone about to cross one. On the home page for all of them,
 * on a province's for its own.
 */
@Component({
  selector: 'bd-passes-link',
  imports: [Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a [routerLink]="path" [fragment]="fragment()">
      <bd-icon name="ac-unit" />
      <!-- One or several: two messages rather than the cases of a plural, which keep their line breaks. -->
      @if (restricted() === 0) {
        <span i18n="@@home.passesOpen">Puertos de montaña: todos abiertos ({{ total() }})</span>
      } @else if (restricted() === 1) {
        <span i18n="@@home.passesRestrictedOne"
          >Puertos de montaña: uno pide precaución o cadenas, o está cerrado</span
        >
      } @else {
        <span i18n="@@home.passesRestrictedMany"
          >Puertos de montaña: {{ restricted() }} piden precaución o cadenas, o están cerrados</span
        >
      }
      <bd-icon name="chevron-right" />
    </a>
  `,
  styles: `
    a {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      margin-top: 0.75rem;
      padding: 0.75rem 0.875rem;
      border-radius: 0.875rem;
      border: 1px solid var(--mat-sys-outline-variant);
      color: inherit;
      text-decoration: none;

      &:hover,
      &:focus-visible {
        background: var(--mat-sys-surface-container-low);
      }
    }

    bd-icon:first-child {
      font-size: 1.4rem;
      color: var(--mat-sys-primary);
    }

    bd-icon:last-child {
      margin-left: auto;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class PassesLink {
  /** How many passes the bulletin reports on. */
  readonly total = input.required<number>();
  /** How many of them ask for caution or chains, or are closed. */
  readonly restricted = input.required<number>();
  /** Where on the page of the passes to land: a province's, from its own page. */
  readonly fragment = input<string>();

  protected readonly path = '/' + pagePath('passes', currentLang());
}
