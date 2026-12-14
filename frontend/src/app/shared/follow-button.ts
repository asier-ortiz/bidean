import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { TripAlerts } from '../core/alerts';
import { FollowedRoads, MAX_FOLLOWED } from '../core/followed-roads';
import { Icon } from './icon';

/**
 * A star that follows a road, so that it shows on the home page. It waits for the stored roads to be
 * read: before that, a tap could not know whether it follows or unfollows.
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
      padding: 0.45rem 0.9rem;
      border-radius: 999px;
      border: 1px solid var(--mat-sys-outline-variant);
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
    .full {
      color: var(--mat-sys-error);
      font: var(--mat-sys-body-small);
    }
  `,
})
export class FollowButton {
  readonly road = input.required<string>();
  /** Only the star, for lists. */
  readonly compact = input(false);

  protected readonly followed = inject(FollowedRoads);
  private readonly alerts = inject(TripAlerts);

  protected readonly following = computed(() => this.followed.isFollowed(this.road()));
  protected readonly full = signal(false);
  protected readonly fullText = $localize`:@@follow.full:Ya sigues ${MAX_FOLLOWED}:max: carreteras, el máximo. Deja de seguir alguna para seguir esta.`;

  protected readonly label = computed(() =>
    this.following()
      ? $localize`:@@follow.unfollowRoad:Dejar de seguir la ${this.road()}:road:`
      : $localize`:@@follow.followRoad:Seguir la ${this.road()}:road:`,
  );

  protected async toggle(): Promise<void> {
    this.full.set(!(await this.alerts.toggleFollow(this.road())));
  }
}
