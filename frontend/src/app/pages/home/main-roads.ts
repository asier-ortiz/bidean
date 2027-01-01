import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { currentLang, pagePath } from '../../core/locale';
import { roadSlug } from '../../core/road-code';
import { Icon } from '../../shared/icon';
import { RoadBadge } from '../../shared/road-badge';
import { SwipeRow } from '../../shared/swipe-row';

/** A main road with what is in force on it: what is news apart from the other roadworks. */
export interface MainRoad {
  code: string;
  incidents: number;
  works: number;
}

/**
 * The main corridors as shortcuts, always the same and in the same order, each with what is in force
 * on it now. Named in so many words: without a caption the choice of roads looked arbitrary, as if
 * they were the ones with most incidents, or the visitor's own. On a phone they are one row that
 * scrolls sideways (SwipeRow): they are shortcuts, and wrapped they stood between the search and
 * the roads the visitor follows.
 */
@Component({
  selector: 'bd-main-roads',
  imports: [Icon, RoadBadge, RouterLink, SwipeRow],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <!-- The caption's line ends with what the page puts in it: on a phone, the link to every road.
         The navigation the caption names is the roads alone. -->
    <div class="head">
      <p id="main-roads-title" class="title" i18n="@@home.mainRoads">Carreteras principales</p>
      <ng-content />
    </div>
    <div class="roads" bdSwipeRow role="navigation" aria-labelledby="main-roads-title">
      @for (road of roads(); track road.code) {
        <a [routerLink]="path(road.code)" class="road">
          <!-- The space is kept (&ngsp;) so that the link is read out "AP-8, 3 incidencias", not "AP-83". -->
          <bd-road-badge [code]="road.code" />&ngsp;
          @if (road.incidents > 0) {
            <span class="count" aria-hidden="true">{{ road.incidents }}</span>
            <span class="visually-hidden" i18n="@@home.mainRoadCount">{road.incidents, plural,
              =1 {1 incidencia}
              other {{{road.incidents}} incidencias}
            }</span>
          } @else if (road.works > 0) {
            <span class="count works" aria-hidden="true"
              ><bd-icon name="construction" />{{ road.works }}</span
            >
            <span class="visually-hidden" i18n="@@home.mainRoadWorks">{road.works, plural,
              =1 {1 obra}
              other {{{road.works}} obras}
            }</span>
          }
        </a>
      }
    </div>
  `,
  styles: `
    :host {
      display: block;
    }
    .head {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: space-between;
      column-gap: 0.25rem;
      margin-bottom: 0.4rem;

      // A link at its end makes the line as tall as a touch asks on a phone, the caption in its
      // middle: the room under the caption is already within the line.
      @media (max-width: 599px) and (pointer: coarse) {
        &:has(a) {
          margin-bottom: 0;
        }
      }
    }
    .title {
      margin: 0;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-label-large);
    }
    .roads {
      gap: 0.5rem;
    }
    .road {
      display: inline-flex;
      align-items: center;
      gap: 0.4rem;
      box-sizing: border-box;
      min-height: var(--bd-target);
      padding: 0.2rem 0.55rem 0.2rem 0.2rem;
      border: 1px solid var(--bd-control-edge);
      border-radius: 0.55rem;
      background: var(--mat-sys-surface-container-low);
      color: var(--mat-sys-on-surface);
      font-size: 1rem;
      text-decoration: none;
      transition: background-color 120ms ease;

      &:hover,
      &:focus-visible {
        background: var(--mat-sys-surface-container-high);
      }

      // Roads with nothing on them just show the badge.
      &:not(:has(.count)) {
        padding-right: 0.2rem;
      }
    }
    .count {
      font-family: var(--bd-font-condensed);
      font-weight: 700;
      color: var(--mat-sys-error);

      // Only roadworks: planned, not news, so not in red.
      &.works {
        display: inline-flex;
        align-items: center;
        gap: 0.1rem;
        color: var(--bd-slow);
      }
    }
  `,
})
export class MainRoads {
  readonly roads = input.required<MainRoad[]>();

  private readonly lang = currentLang();

  protected path(code: string): string {
    return '/' + pagePath('road', this.lang, roadSlug(code));
  }
}
