import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Incident } from '../../core/incidents';
import { currentLang, pagePath } from '../../core/locale';
import { PROVINCES, PROVINCE_SLUGS, provinceName } from '../../core/provinces';

/**
 * The three provinces, each with how many incidents are in force in it, and each a way to its page:
 * where most of what is on the roads is, at a glance.
 */
@Component({
  selector: 'bd-province-links',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <nav i18n-aria-label="@@home.provinces" aria-label="Por provincia">
      @for (entry of entries(); track entry.province) {
        <a [routerLink]="entry.path">
          <span class="name">{{ entry.name }}</span>
          <!-- The space is kept (&ngsp;) so that the name and the count are read as two words. -->
          &ngsp;<span class="count" aria-hidden="true">{{ entry.count }}</span>
          <span class="visually-hidden" i18n="@@home.mainRoadCount">{entry.count, plural,
            =1 {1 incidencia}
            other {{{entry.count}} incidencias}
          }</span>
        </a>
      }
    </nav>
  `,
  styles: `
    nav {
      display: flex;
      flex-wrap: wrap;
      gap: 0.5rem;
      margin-top: 0.75rem;
    }

    a {
      display: inline-flex;
      align-items: baseline;
      gap: 0.4rem;
      /* By its padding and not a least height: the name and the count stay on one baseline. */
      padding: max(0.4rem, (var(--bd-target) - 1.25rem) / 2 - 1px) 0.8rem;
      border-radius: 999px;
      border: 1px solid var(--bd-control-edge);
      color: inherit;
      font: var(--mat-sys-label-large);
      text-decoration: none;

      &:hover,
      &:focus-visible {
        background: var(--mat-sys-surface-container-low);
      }
    }

    .count {
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class ProvinceLinks {
  /** What is in force now, each incident once. */
  readonly incidents = input.required<readonly Incident[]>();

  private readonly lang = currentLang();

  protected readonly entries = computed(() =>
    PROVINCES.map((province) => ({
      province,
      name: provinceName(province),
      path: '/' + pagePath('province', this.lang, PROVINCE_SLUGS[province]),
      count: this.incidents().filter((incident) => incident.properties.provinces.includes(province))
        .length,
    })),
  );
}
