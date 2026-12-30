import { ChangeDetectionStrategy, Component, PLATFORM_ID, inject, input } from '@angular/core';
import { NgTemplateOutlet, isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { MountainPass } from '../api/models';
import { Formats } from '../core/format';
import { currentLang, pagePath } from '../core/locale';
import { Now } from '../core/now';
import { PASS_STATES, passCause, passName, passStates, worstState } from '../core/passes';
import { roadSlug } from '../core/road-code';
import { Icon } from './icon';
import { RoadBadge } from './road-badge';

/**
 * Mountain passes and what each allows, as the latest bulletin says: named, with their road, why
 * (when the bulletin says) and how long ago. Each may lead to its road's page.
 */
@Component({
  selector: 'bd-pass-list',
  imports: [Icon, NgTemplateOutlet, RoadBadge, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ul class="passes" [class.compact]="compact()">
      @for (pass of passes(); track pass.id) {
        <li [attr.data-state]="worst(pass)" [class]="level(pass)">
          @if (linked() && pass.road) {
            <a class="pass" [routerLink]="roadPath(pass.road)">
              <ng-container *ngTemplateOutlet="content; context: { $implicit: pass }" />
            </a>
          } @else {
            <div class="pass">
              <ng-container *ngTemplateOutlet="content; context: { $implicit: pass }" />
            </div>
          }
        </li>
      }
    </ul>

    <ng-template #content let-pass>
      <!-- In the list of them all the plate at the end of a row says the state: a mark at its
           start said it again in colour alone, eighty times. -->
      @if (!compact()) {
        <bd-icon name="ac-unit" />
      }
      <span class="body">
        <span class="title">
          <strong>{{ name(pass) }}</strong>
          @if (showRoad() && pass.road) {
            &ngsp;<bd-road-badge [code]="pass.road" />
          }
        </span>
        @if (plate(pass); as plate) {
          &ngsp;<span
            class="plate"
            [class.in-row]="compact()"
            [class.quiet]="compact() && worst(pass) === 'OPEN'"
            >{{ plate }}</span
          >
        }
        @if (apart(pass); as apart) {
          <!-- On a card, under the name; in a row with no plate, in the plate's place. -->
          @if (!compact() || !plate(pass)) {
            &ngsp;<span class="state">{{ apart }}</span>
          }
        }
        @if (!compact() || cause(pass) || (plate(pass) && apart(pass))) {
          <span class="meta">
            @if (cause(pass); as cause) {
              <span>{{ cause }}</span>
            }
            @if (compact() && plate(pass) && apart(pass); as vehicles) {
              <span>{{ vehicles }}</span>
            }
            @if (browser && !compact()) {
              <span i18n="@@pass.reported"
                >Boletín de {{ formats.relativeTime(pass.reportedAt, now.value()) }}</span
              >
            }
          </span>
        }
      </span>
    </ng-template>
  `,
  styleUrl: './pass-list.scss',
})
export class PassList {
  readonly passes = input.required<MountainPass[]>();
  /** On a page of several roads, which road each pass is on. */
  readonly showRoad = input(false);
  /** Each pass leads to its road's page. */
  readonly linked = input(false);
  /**
   * A row each, the name and at the row's end the plate with the state, without the bulletin's time:
   * for the list of them all, which says once when the bulletin is from. As the board at the foot
   * of a pass: an open pass's plate is only a line, and those that ask something stand out.
   */
  readonly compact = input(false);

  protected readonly now = inject(Now);
  protected readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly lang = currentLang();
  protected readonly formats = new Formats(this.lang);

  protected readonly name = passName;
  protected readonly worst = worstState;

  /**
   * What the pass asks, in a word: the most any vehicle is asked. On a card's top edge, and at the
   * end of a row in the list of them all. None for a state the bulletin tells in words of its own.
   */
  protected plate(pass: MountainPass): string | null {
    const worst = worstState(pass);
    return worst === 'UNKNOWN' ? null : PASS_STATES[worst].label;
  }

  /**
   * What the plate does not say: what each kind of vehicle is asked when it is not the same for
   * all, or the bulletin's own words for a state with no plate.
   */
  protected apart(pass: MountainPass): string | null {
    const states = passStates(pass);
    return states === this.plate(pass) ? null : states;
  }

  /** The colours of its plate. */
  protected level(pass: MountainPass): string {
    switch (worstState(pass)) {
      case 'CLOSED':
        return 'level-severe';
      case 'CHAINS':
        return 'level-serious';
      case 'CAUTION':
        return 'level-caution';
      default:
        return 'level-fine';
    }
  }

  protected cause(pass: MountainPass): string | null {
    return passCause(pass.cause);
  }

  protected roadPath(code: string): string {
    return '/' + pagePath('road', this.lang, roadSlug(code));
  }
}
