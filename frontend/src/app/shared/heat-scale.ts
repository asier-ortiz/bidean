import { ChangeDetectionStrategy, Component } from '@angular/core';

/**
 * The key to a heatmap's one blue: fewer to more. Decorative for screen readers, which have the
 * chart's own description and its table.
 */
@Component({
  selector: 'bd-heat-scale',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'aria-hidden': 'true' },
  template: `
    <span i18n="@@history.fewer">Menos</span>
    <span class="gradient"></span>
    <span i18n="@@history.more">Más</span>
  `,
  styles: `
    :host {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      justify-content: flex-end;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-label-medium);
    }
    .gradient {
      width: 8rem;
      height: 0.5rem;
      border-radius: 999px;
      background: linear-gradient(
        90deg,
        light-dark(#cce3fd, #0e3d7e),
        light-dark(#338ced, #338ced),
        light-dark(#0e3d7e, #cce3fd)
      );
    }
  `,
})
export class HeatScale {}
