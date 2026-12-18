import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RoadAlerts } from '../core/alerts';
import { FollowedRoads, MAX_FOLLOWED } from '../core/followed-roads';
import { WAYS, Way, wayLabel } from '../core/ways';
import { Icon } from './icon';

/**
 * A star that follows a road, so that it shows on the home page and its alerts tell of it; once
 * followed, beside it, the way it is followed in: both, or towards one end. It waits for the stored
 * roads to be read: before that, a tap could not know whether it follows or unfollows.
 */
@Component({
  selector: 'bd-follow-button',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.compact]': 'compact()' },
  template: `
    <button
      type="button"
      [attr.aria-pressed]="following()"
      [attr.aria-label]="compact() ? label() : null"
      [title]="full() ? fullText : label()"
      [disabled]="!followed.loaded()"
      (click)="toggle()"
    >
      <bd-icon [name]="following() ? 'star-filled' : 'star'" />
      @if (!compact()) {
        @if (following()) {
          <span i18n="@@follow.following">Siguiendo</span>
        } @else {
          <span i18n="@@follow.follow">Seguir</span>
        }
      }
    </button>
    @if (following() && !compact()) {
      <label class="way">
        <span class="visually-hidden" i18n="@@follow.way">Sentido que sigues</span>
        <select (change)="changeWay($any($event.target).value)">
          <option value="" [selected]="!followedWay()" i18n="@@follow.bothWays">
            Los dos sentidos
          </option>
          @for (way of ways; track way) {
            <option [value]="way" [selected]="followedWay() === way">{{ wayName(way) }}</option>
          }
        </select>
      </label>
    }
    @if (full()) {
      <span class="full" role="status">{{ fullText }}</span>
    }
  `,
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 0.5rem;
    }
    button {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      min-height: var(--bd-target);
      padding: 0.45rem 0.9rem;
      border-radius: 999px;
      border: 1px solid var(--bd-control-edge);
      background: none;
      color: var(--mat-sys-primary);
      font: var(--mat-sys-label-large);
      cursor: pointer;

      &[aria-pressed='true'] {
        border-color: transparent;
        background: var(--mat-sys-secondary-container);
        color: var(--mat-sys-on-secondary-container);

        bd-icon {
          color: var(--bd-sign-amber);
        }
      }

      &:hover:not(:disabled),
      &:focus-visible {
        background: var(--mat-sys-surface-container-high);
      }

      &:disabled {
        cursor: default;
        opacity: 0.6;
      }
    }
    // An icon alone, beside a road in a list.
    :host(.compact) button {
      justify-content: center;
      width: 2.75rem;
      height: 2.75rem;
      padding: 0;
      border: 0;
      color: var(--mat-sys-on-surface-variant);
      font-size: 1.15rem;

      &[aria-pressed='true'] {
        background: none;
      }
    }
    .way select {
      min-height: max(2.3rem, var(--bd-target));
      padding: 0 0.6rem;
      border: 1px solid var(--bd-control-edge);
      border-radius: 999px;
      background: var(--mat-sys-surface);
      color: var(--mat-sys-on-surface);
      font: var(--mat-sys-label-large);
    }
    .full {
      color: var(--mat-sys-error);
      font: var(--mat-sys-body-small);
    }
  `,
})
export class FollowButton {
  readonly road = input.required<string>();
  /** Only the star, for lists: the road is followed both ways. */
  readonly compact = input(false);
  /** The road's towns from one end to the other, to name its ways after. */
  readonly towns = input<readonly string[]>([]);
  /** The way the page shows, which a road followed from it is followed in. */
  readonly way = input<Way | null>(null);

  protected readonly followed = inject(FollowedRoads);
  private readonly alerts = inject(RoadAlerts);

  protected readonly ways = WAYS;
  protected readonly following = computed(() => this.followed.isFollowed(this.road()));
  protected readonly followedWay = computed(() => this.followed.wayOf(this.road()));
  protected readonly full = signal(false);
  protected readonly fullText = $localize`:@@follow.full:Ya sigues ${MAX_FOLLOWED}:max: carreteras, el máximo. Deja de seguir alguna para seguir esta.`;

  protected readonly label = computed(() =>
    this.following()
      ? $localize`:@@follow.unfollowRoad:Dejar de seguir la ${this.road()}:road:`
      : $localize`:@@follow.followRoad:Seguir la ${this.road()}:road:`,
  );

  protected async toggle(): Promise<void> {
    this.full.set(!(await this.alerts.toggleFollow(this.road(), this.way() ?? undefined)));
  }

  protected wayName(way: Way): string {
    return wayLabel(way, this.towns());
  }

  protected async changeWay(value: string): Promise<void> {
    await this.alerts.setWay(
      this.road(),
      WAYS.find((way) => way === value),
    );
  }
}
