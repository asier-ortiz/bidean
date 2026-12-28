import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { Road } from '../../api/models';
import { AlertSettings } from '../../core/alert-settings';
import { FollowedRoads, followedLegs, stretchOf } from '../../core/followed-roads';
import { Formats } from '../../core/format';
import {
  INCIDENT_TYPES,
  Incident,
  closesRoad,
  incidentDetail,
  trafficImpact,
} from '../../core/incidents';
import { IncidentStore } from '../../core/incident-store';
import { currentLang, pagePath } from '../../core/locale';
import { roadEnds } from '../../core/road-finder';
import { roadSlug } from '../../core/road-code';
import { legStatus } from '../../core/legs';
import { wayLabel } from '../../core/ways';
import { AlertButton } from '../../shared/alert-button';
import { Icon } from '../../shared/icon';
import { RoadBadge } from '../../shared/road-badge';

interface FollowedRoad {
  road: string;
  /**
   * "Bilbao – Zaragoza · Hacia Bilbao": its ends, and the way it is followed in. For a stretch of
   * it, "km 29,7–35,9 · Hacia Bilbao": the stretch comes first and takes the place of the ends,
   * which a narrow screen would cut the line at.
   */
  ends: string | null;
  /** In force on the road, most important first. */
  inForce: Incident[];
}

/** Rows shown before the rest fold away, unless more roads than that have something in force. */
const SHOWN = 5;

/**
 * The roads the visitor follows, each with what is in force on it now in the way it is followed, and
 * their notifications: when they come, once they are on, and before that the offer to turn them on.
 * Roads with something in force come first and are always shown; past five rows, the clear ones fold
 * into one line that already says they are clear.
 */
@Component({
  selector: 'bd-followed-roads-panel',
  imports: [AlertButton, Icon, RoadBadge, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="head">
      <h2 id="followed-title" i18n="@@home.roadsTitle">Tus carreteras</h2>
      <!-- On, the notifications say when they come, beside the heading. -->
      @if (followed.alert()) {
        <bd-alert-button />
      }
    </div>
    <!-- Off, they are offered in a line of their own, which says what they are for: a word beside
         the heading did not. -->
    @if (!followed.alert()) {
      <button type="button" class="notify" aria-haspopup="dialog" (click)="alertSettings.show()">
        <bd-icon name="notifications" />
        <span class="words">
          <!-- One under the other; the space is for whoever hears them read out as one name. -->
          <strong i18n="@@alerts.enable">Activar notificaciones</strong>&ngsp;
          <span i18n="@@home.alertsInvite">Te avisamos cuando pase algo en ellas.</span>
        </span>
        <bd-icon name="chevron-right" class="chevron" />
      </button>
    }
    <ul class="list" id="followed-list">
      @for (entry of shown(); track entry.road) {
        <li [attr.data-type]="entry.inForce[0]?.properties?.type ?? null">
          <!-- Under the pointer, or reached with the keyboard, its line stands out on the map. -->
          <a
            class="row"
            [routerLink]="roadPath(entry.road)"
            (mouseenter)="pointed.emit(entry.road)"
            (mouseleave)="pointed.emit(null)"
            (focus)="pointed.emit(entry.road)"
            (blur)="pointed.emit(null)"
          >
            <bd-road-badge [code]="entry.road" />
            <span class="text">
              @if (entry.ends) {
                <span class="ends">{{ entry.ends }}</span>
              }
              @if (!store.loaded() && store.error()) {
                <!-- Not "loading" for ever: the incidents did not come. -->
                <span class="state" i18n="@@home.roadNoData">Sin datos ahora mismo</span>
              } @else if (!store.loaded()) {
                <span class="state">
                  <span class="visually-hidden" i18n="@@common.loading">Cargando…</span>
                  <span class="skeleton state-skeleton" aria-hidden="true"></span>
                </span>
              } @else if (entry.inForce[0]; as worst) {
                <span class="state busy">
                  <bd-icon [name]="icon(worst)" />
                  <span>{{ label(worst) }}</span>
                  @if (km(worst); as km) {
                    <span class="km">{{ km }}</span>
                  }
                  @if (closed(worst)) {
                    <span class="closed">{{ impact(worst) }}</span>
                  }
                  @if (entry.inForce.length > 1) {
                    <span class="more" i18n="@@home.roadMore"
                      >y {{ entry.inForce.length - 1 }} más</span
                    >
                  }
                </span>
              } @else {
                <span class="state clear">
                  <bd-icon name="check-circle" />
                  <span i18n="@@map.road.none">Sin incidencias en vigor</span>
                </span>
              }
            </span>
            <bd-icon name="chevron-right" class="chevron" />
          </a>
        </li>
      }
    </ul>
    @if (foldable() > 0) {
      <button
        type="button"
        class="text-button more-roads"
        aria-controls="followed-list"
        [attr.aria-expanded]="expanded()"
        (click)="expanded.set(!expanded())"
      >
        @if (expanded()) {
          <span i18n="@@common.showLess">Ver menos</span>
        } @else if (store.loaded()) {
          <ng-container i18n="@@home.roadsMoreClear">{foldable(), plural,
            =1 {Y 1 carretera más, sin incidencias}
            other {Y {{ foldable() }} carreteras más, sin incidencias}
          }</ng-container>
        } @else {
          <ng-container i18n="@@home.roadsMore">{foldable(), plural,
            =1 {Y 1 carretera más}
            other {Y {{ foldable() }} carreteras más}
          }</ng-container>
        }
      </button>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.5rem;
    }
    .head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
    }
    // The heading keeps its line: beside it, the hours of the way back go under those of the way
    // out before the heading gives way.
    h2 {
      flex: none;
      margin: 0;
      font-family: var(--bd-font-condensed);
      font-weight: 600;
      font-size: 1.35rem;
      white-space: nowrap;
    }
    // Its room is kept before the first paint with the roads' (theme.js), which must know its height.
    .notify {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      box-sizing: border-box;
      min-height: 3.75rem;
      padding: 0.5rem 0.75rem;
      border: 1px solid
        color-mix(in srgb, var(--mat-sys-primary) 55%, var(--mat-sys-outline-variant));
      border-radius: 0.875rem;
      background: none;
      color: inherit;
      font: inherit;
      text-align: start;
      cursor: pointer;

      > bd-icon:first-child {
        flex: none;
        font-size: 1.4rem;
        color: var(--mat-sys-primary);
      }

      &:hover,
      &:focus-visible {
        background: var(--mat-sys-surface-container-low);
      }
    }
    .words {
      display: grid;
      flex: 1;
      min-width: 0;

      strong {
        color: var(--mat-sys-primary);
        font: var(--mat-sys-label-large);
      }

      span {
        color: var(--mat-sys-on-surface-variant);
        font: var(--mat-sys-body-medium);
      }
    }
    .list {
      display: grid;
      margin: 0;
      padding: 0;
      list-style: none;
      border-radius: 0.875rem;
      background: var(--mat-sys-surface-container-low);
      overflow: hidden;
    }
    li + li {
      border-top: 1px solid var(--mat-sys-outline-variant);
    }
    .row {
      display: flex;
      align-items: center;
      gap: 0.75rem;
      padding: 0.6rem 0.75rem;
      color: inherit;
      text-decoration: none;

      &:hover,
      &:focus-visible {
        background: var(--mat-sys-surface-container-high);
      }
    }
    .text {
      display: grid;
      flex: 1;
      min-width: 0;
    }
    .ends {
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      font: var(--mat-sys-title-small);
    }
    .state {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 0 0.4rem;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-medium);

      bd-icon {
        font-size: 1.05rem;
      }
    }
    // While the incidents come (styles.scss): a shape as tall as the line that says how the road is.
    .state-skeleton {
      width: 8rem;
      height: 0.8rem;
      margin-block: 0.225rem;
    }
    .busy bd-icon {
      color: var(--bd-type-line);
    }
    .clear bd-icon {
      color: var(--bd-ok);
    }
    .km,
    .more {
      color: var(--mat-sys-on-surface-variant);
    }
    .closed {
      color: var(--bd-stopped);
      font-weight: 600;
    }
    .chevron {
      color: var(--mat-sys-on-surface-variant);
    }
    .more-roads {
      justify-self: start;
    }
  `,
})
export class FollowedRoadsPanel {
  /** The catalogue, for the towns at each road's ends. */
  readonly roads = input<readonly Road[]>([]);
  /**
   * The road under the pointer or the keyboard's focus, and null once neither is on one: for the
   * page's map, beside the list on a wide screen, to show which of its lines that road is.
   */
  readonly pointed = output<string | null>();

  protected readonly followed = inject(FollowedRoads);
  protected readonly alertSettings = inject(AlertSettings);
  protected readonly store = inject(IncidentStore);
  private readonly lang = currentLang();
  private readonly formats = new Formats(this.lang);

  protected readonly expanded = signal(false);

  protected readonly entries = computed<FollowedRoad[]>(() => {
    const byCode = new Map(this.roads().map((road) => [road.code, road]));
    return this.followed.list().map((followed) => {
      const known = byCode.get(followed.road);
      const way = followed.way ? wayLabel(followed.way, known?.towns ?? []) : null;
      const stretch = stretchOf(followed);
      const km = stretch ? this.formats.kmRange(stretch.from, stretch.to) : null;
      return {
        road: followed.road,
        ends:
          [km ?? (known ? roadEnds(known) : null), way].filter((part) => part).join(' · ') || null,
        inForce: legStatus(followedLegs([followed]), this.store.inForce(), []).inForce,
      };
    });
  });

  /** Roads with something in force first; within each group, the order they were followed in. */
  private readonly ordered = computed(() => {
    const entries = this.entries();
    if (!this.store.loaded()) {
      return entries;
    }
    return [
      ...entries.filter((entry) => entry.inForce.length > 0),
      ...entries.filter((entry) => entry.inForce.length === 0),
    ];
  });

  /** Rows shown while folded: five, or every road with something in force if there are more. */
  private readonly unfolded = computed(() => {
    const busy = this.store.loaded()
      ? this.ordered().filter((entry) => entry.inForce.length > 0).length
      : 0;
    return Math.max(SHOWN, busy);
  });

  /** How many roads fold away, every one of them clear once the incidents have loaded. */
  protected readonly foldable = computed(() =>
    Math.max(0, this.ordered().length - this.unfolded()),
  );

  protected readonly shown = computed(() =>
    this.expanded() ? this.ordered() : this.ordered().slice(0, this.unfolded()),
  );

  protected roadPath(road: string): string {
    return '/' + pagePath('road', this.lang, roadSlug(road));
  }

  protected icon(incident: Incident) {
    return INCIDENT_TYPES[incident.properties.type].icon;
  }

  protected label(incident: Incident): string {
    return (
      incidentDetail(incident.properties.detail) ?? INCIDENT_TYPES[incident.properties.type].one
    );
  }

  protected readonly closed = closesRoad;
  protected readonly impact = trafficImpact;

  protected km(incident: Incident): string | null {
    return this.formats.place(incident.properties);
  }
}
