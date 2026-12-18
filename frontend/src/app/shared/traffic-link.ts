import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { BoundingBox } from '../api/models';
import { googleMapsTraffic } from '../core/google-maps';
import { Icon } from './icon';

/**
 * Under a map of incidents, the way to a map of how the traffic is moving: Bidean shows what the
 * Traffic Directorate publishes, an accident, works, a closed road, and no public feed says how fast
 * the cars are going. Google Maps does, so the page leads there rather than leave it unsaid.
 */
@Component({
  selector: 'bd-traffic-link',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (href(); as href) {
      <a [href]="href" target="_blank" rel="noopener">
        <bd-icon name="traffic" />
        <span i18n="@@traffic.googleMaps">Ver el tráfico en Google Maps</span>
        <!-- The space is kept (&ngsp;) for whoever hears the link read out. -->
        &ngsp;<span class="visually-hidden" i18n="@@common.newTab">(se abre en otra pestaña)</span>
        <bd-icon name="open-in-new" class="out" />
      </a>
    }
  `,
  styles: `
    a {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      box-sizing: border-box;
      min-height: var(--bd-target);
      padding: 0.35rem 0.25rem;
      color: var(--mat-sys-primary);
      font: var(--mat-sys-label-large);
      text-decoration: none;

      &:hover,
      &:focus-visible {
        text-decoration: underline;
      }
    }

    .out {
      font-size: 0.9em;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class TrafficLink {
  /** The rectangle the page's own map frames; none while it is not known, and then no link. */
  readonly bounds = input<BoundingBox | null | undefined>(null);

  protected readonly href = computed(() => {
    const bounds = this.bounds();
    return bounds ? googleMapsTraffic(bounds) : null;
  });
}
