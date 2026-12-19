import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { currentLang, pagePath } from '../../core/locale';
import { Icon } from '../../shared/icon';

/** A road with more municipalities than these shows only its first ones and its last on a phone. */
const SHOWN_WHOLE = 6;
/** How many lead a folded list, before the gap and the last one. */
const LEADING = 3;

/**
 * The municipalities a road passes through, from one end to the other, each leading to its page when
 * it has one. A long road passes through fifteen or twenty-five: on a phone those in the middle wait
 * folded, between the first three and the last. The two ends say where the road goes, and what the
 * button offers is always more than is shown.
 */
@Component({
  selector: 'bd-road-towns',
  imports: [Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <p class="towns" id="road-towns" [class.expanded]="open()">
      <bd-icon name="location-on" />
      <span class="visually-hidden" i18n="@@road.towns">Localidades por las que pasa:</span>
      <span class="list">
        @for (town of links(); track town.name; let last = $last) {
          <span [class.middle]="town.middle">
            @if (town.path) {
              <a [routerLink]="town.path">{{ town.name }}</a>
            } @else {
              <span>{{ town.name }}</span>
            }
            <!-- The separator is a string, so that its spaces are kept. -->
            <span aria-hidden="true">{{ last ? '' : ' · ' }}</span>
          </span>
          @if (town.beforeGap) {
            <span class="gap" aria-hidden="true">{{ '… · ' }}</span>
          }
        }
      </span>
    </p>
    @if (folds()) {
      <button
        type="button"
        class="text-button toggle"
        aria-controls="road-towns"
        [attr.aria-expanded]="open()"
        (click)="open.set(!open())"
      >
        @if (open()) {
          <span i18n="@@road.townsLess">Ver menos</span>
        } @else {
          <span i18n="@@road.townsAll">Ver las {{ towns().length }} localidades</span>
        }
      </button>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .towns {
      display: flex;
      align-items: flex-start;
      gap: 0.25rem;
      margin: 0.25rem 0 0;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-medium);

      bd-icon {
        margin-top: 0.05rem;
      }

      // A town's name leads to its page: underlined, in the colour of the line it is in.
      a {
        color: inherit;
        text-decoration-color: var(--mat-sys-outline);
        text-underline-offset: 0.15em;

        &:hover,
        &:focus-visible {
          color: var(--mat-sys-primary);
          text-decoration-color: currentColor;
        }
      }
    }
    // What stands for the towns folded away: only where they are.
    .gap {
      display: none;
    }
    .toggle {
      margin-left: 1.5rem;
    }
    // A wider screen has room for them all.
    @media (min-width: 600px) {
      .toggle {
        display: none;
      }
    }
    // On a phone a long road's municipalities took four lines before the strip: its first ones and
    // its last, until asked.
    @media (max-width: 599px) {
      .towns:not(.expanded) {
        .middle {
          display: none;
        }
        .gap {
          display: inline;
        }
      }
    }
  `,
})
export class RoadTowns {
  /** From one end of the road to the other. */
  readonly towns = input.required<readonly string[]>();
  /** The page of each town that has one, by its name: a village at the end of a lane has none. */
  readonly slugs = input<Record<string, string>>({});

  private readonly lang = currentLang();

  protected readonly folds = computed(() => this.towns().length > SHOWN_WHOLE);
  /** Unfolded by the reader; folded again on another road. */
  protected readonly open = linkedSignal({ source: this.towns, computation: () => false });

  protected readonly links = computed(() => {
    const towns = this.towns();
    const slugs = this.slugs();
    const fold = this.folds();
    return towns.map((name, at) => ({
      name,
      path: slugs[name] ? '/' + pagePath('town', this.lang, slugs[name]) : null,
      /** Folded away on a phone until asked for. */
      middle: fold && at >= LEADING && at < towns.length - 1,
      /** The last one before those folded: the gap is marked after it. */
      beforeGap: fold && at === LEADING - 1,
    }));
  });
}
