import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { AlertSettings } from '../core/alert-settings';
import { RoadAlerts } from '../core/alerts';
import { Confirmations } from '../core/confirmations';
import { FollowedRoads, MAX_FOLLOWED } from '../core/followed-roads';
import { Formats } from '../core/format';
import { currentLang } from '../core/locale';
import { WAYS, Way, wayLabel } from '../core/ways';
import { Icon } from './icon';

let menus = 0;

/**
 * Follows a road, so that it shows on the home page and its notifications tell of it. Not followed,
 * one tap follows it. Followed, the same button says so, with the way if it is one, and opens what
 * can be done about it: follow it both ways or towards one end, or stop. In a list it is only a star,
 * which follows and unfollows. Whatever it does is said back in a floating message, since the result
 * shows on another page; while the notifications are off, the message offers to turn them on. It
 * waits for the stored roads to be read: before that, a tap could not know whether it follows or
 * unfollows.
 */
@Component({
  selector: 'bd-follow-button',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    '[class.compact]': 'compact()',
    '(document:click)': 'closeFromOutside($event)',
    '(document:keydown.escape)': 'closeAtEscape()',
  },
  template: `
    @if (compact()) {
      <button
        type="button"
        class="star"
        [attr.aria-pressed]="following()"
        [attr.aria-label]="label()"
        [title]="label()"
        [disabled]="!followed.loaded()"
        (click)="toggle()"
      >
        <bd-icon [name]="following() ? 'star-filled' : 'star'" />
      </button>
    } @else if (!following()) {
      <button
        type="button"
        class="pill"
        [title]="label()"
        [disabled]="!followed.loaded()"
        (click)="toggle()"
      >
        <bd-icon name="star" />
        <span i18n="@@follow.follow">Seguir</span>
      </button>
    } @else {
      <button
        #opener
        type="button"
        class="pill on"
        [attr.aria-expanded]="open()"
        [attr.aria-controls]="menuId"
        (click)="open.set(!open())"
      >
        <bd-icon name="star-filled" />
        <span i18n="@@follow.following">Siguiendo</span>
        @if (followedWay(); as way) {
          <!-- The space is for whoever hears the button read out: nothing draws it. -->
          <span class="way-name">&ngsp;· {{ wayName(way) }}</span>
        }
        @if (stretch(); as stretch) {
          <span class="way-name">&ngsp;· {{ stretch }}</span>
        }
        <bd-icon class="caret" name="chevron-right" />
      </button>
      @if (open()) {
        <div class="menu" [id]="menuId" role="group" [attr.aria-labelledby]="menuId + '-title'">
          @if (stretch(); as stretch) {
            <!-- A stretch comes from a drive looked up between two places: here it can only be let
                 go of, for the whole road. -->
            <p class="menu-title" i18n="@@follow.stretch">Tramo que sigues</p>
            <p class="stretch">{{ stretch }}</p>
            <button type="button" (click)="followWhole()">
              <bd-icon name="add" />
              <span i18n="@@follow.whole">Seguir toda la carretera</span>
            </button>
            <span class="rule" aria-hidden="true"></span>
          }
          <p class="menu-title" [id]="menuId + '-title'" i18n="@@follow.way">Sentido que sigues</p>
          <button type="button" [attr.aria-pressed]="!followedWay()" (click)="changeWay(undefined)">
            <span class="mark"></span>
            <span i18n="@@follow.bothWays">Los dos sentidos</span>
          </button>
          @for (way of ways; track way) {
            <button
              type="button"
              [attr.aria-pressed]="followedWay() === way"
              (click)="changeWay(way)"
            >
              <span class="mark"></span>
              <span>{{ wayName(way) }}</span>
            </button>
          }
          <span class="rule" aria-hidden="true"></span>
          <button type="button" class="stop" (click)="toggle()">
            <bd-icon name="close" />
            <span i18n="@@follow.stop">Dejar de seguir</span>
          </button>
        </div>
      }
    }
  `,
  styles: `
    :host {
      position: relative;
      display: inline-flex;
      max-width: 100%;
    }
    .pill {
      display: inline-flex;
      align-items: center;
      gap: 0.35rem;
      max-width: 100%;
      min-height: var(--bd-target);
      padding: 0.45rem 0.9rem;
      border-radius: 999px;
      border: 1px solid var(--bd-control-edge);
      background: none;
      color: var(--mat-sys-primary);
      font: var(--mat-sys-label-large);
      cursor: pointer;

      &.on {
        padding-right: 0.55rem;
        border-color: transparent;
        background: var(--mat-sys-secondary-container);
        color: var(--mat-sys-on-secondary-container);

        bd-icon:first-child {
          color: var(--bd-sign-amber);
        }
      }

      &:hover:not(:disabled),
      &:focus-visible {
        background: var(--mat-sys-surface-container-high);
      }

      // Followed, it keeps its colour under the pointer and while its list is open.
      &.on:hover,
      &.on:focus-visible,
      &.on[aria-expanded='true'] {
        background: color-mix(
          in srgb,
          var(--mat-sys-on-secondary-container) 9%,
          var(--mat-sys-secondary-container)
        );
      }

      &:disabled {
        cursor: default;
        opacity: 0.6;
      }
    }
    // The way a road is followed in, when it is one: a long town's name gives way first.
    .way-name {
      overflow: hidden;
      min-width: 0;
      text-overflow: ellipsis;
      white-space: nowrap;
    }
    // The arrow of a list that opens under the button; up while it is open.
    .caret {
      flex: none;
      transform: rotate(90deg);
      transition: transform 120ms ease;

      [aria-expanded='true'] > & {
        transform: rotate(-90deg);
      }
    }
    .menu {
      position: absolute;
      z-index: 4;
      top: calc(100% + 0.35rem);
      left: 0;
      display: grid;
      width: max-content;
      min-width: 100%;
      max-width: min(20rem, calc(100vw - 2rem));
      padding: 0.35rem;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 0.875rem;
      background: var(--mat-sys-surface-container);
      color: var(--mat-sys-on-surface);
      box-shadow: var(--mat-sys-level2);

      button {
        display: flex;
        align-items: center;
        gap: 0.6rem;
        min-height: max(2.5rem, var(--bd-target));
        padding: 0.4rem 0.9rem 0.4rem 0.6rem;
        border: 0;
        border-radius: 0.5rem;
        background: none;
        color: inherit;
        font: var(--mat-sys-body-large);
        text-align: start;
        cursor: pointer;

        &:hover,
        &:focus-visible {
          background: var(--mat-sys-surface-container-highest);
        }

        &:focus-visible {
          outline: 2px solid var(--mat-sys-primary);
          outline-offset: -2px;
        }

        &[aria-pressed='true'] {
          font-weight: 600;
        }
      }
    }
    .menu-title {
      margin: 0;
      padding: 0.4rem 0.6rem 0.25rem;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-label-medium);
    }
    // The kilometres of the stretch followed, under their title.
    .stretch {
      margin: 0;
      padding: 0 0.6rem 0.25rem;
      font: var(--mat-sys-body-large);
    }
    .menu button > bd-icon {
      width: 1.1rem;
      color: var(--mat-sys-on-surface-variant);
    }
    // One of them is chosen, as a radio button shows it.
    .mark {
      flex: none;
      box-sizing: border-box;
      width: 1.1rem;
      height: 1.1rem;
      border: 2px solid var(--bd-control-edge);
      border-radius: 50%;

      [aria-pressed='true'] > & {
        border: 0.35rem solid var(--mat-sys-primary);
      }
    }
    // Stopping is apart from the ways, under a rule.
    .rule {
      margin: 0.35rem 0.25rem;
      border-top: 1px solid var(--mat-sys-outline-variant);
    }
    .stop bd-icon {
      width: 1.1rem;
      color: var(--mat-sys-on-surface-variant);
    }
    // An icon alone, beside a road in a list.
    .star {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      width: 2.75rem;
      height: 2.75rem;
      padding: 0;
      border: 0;
      border-radius: 999px;
      background: none;
      color: var(--mat-sys-on-surface-variant);
      font-size: 1.15rem;
      cursor: pointer;

      &[aria-pressed='true'] bd-icon {
        color: var(--bd-sign-amber);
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
  private readonly alertSettings = inject(AlertSettings);
  private readonly confirmations = inject(Confirmations);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly opener = viewChild<ElementRef<HTMLButtonElement>>('opener');
  private readonly formats = new Formats(currentLang());

  protected readonly ways = WAYS;
  protected readonly following = computed(() => this.followed.isFollowed(this.road()));
  protected readonly followedWay = computed(() => this.followed.wayOf(this.road()));
  /** "km 29,7–35,9" when the road is followed along a stretch; null for the whole of it. */
  protected readonly stretch = computed(() => {
    const stretch = this.followed.stretchOf(this.road());
    return stretch ? this.formats.kmRange(stretch.from, stretch.to) : null;
  });
  /** What can be done about a followed road, open under the button. */
  protected readonly open = signal(false);
  protected readonly menuId = `follow-menu-${++menus}`;

  protected readonly label = computed(() =>
    this.following()
      ? $localize`:@@follow.unfollowRoad:Dejar de seguir la ${this.road()}:road:`
      : $localize`:@@follow.followRoad:Seguir la ${this.road()}:road:`,
  );

  /** Follows the road, or stops following it, and says so; a road unfollowed can be put back. */
  protected async toggle(): Promise<void> {
    const road = this.road();
    const at = this.followed.list().findIndex((followed) => followed.road === road);
    const was = this.followed.list()[at];
    const host = this.host.nativeElement;
    const held = this.open() || host.contains(host.ownerDocument.activeElement);
    this.open.set(false);
    if (held && !this.compact()) {
      // The button pressed gives way to another, "Seguir" to "Siguiendo" or back, and the list that
      // hung from it goes with it: the keyboard moves to the button in its place, not to nowhere.
      afterNextRender(() => host.querySelector('button')?.focus(), { injector: this.injector });
    }
    if (!(await this.alerts.toggleFollow(road, this.way() ?? undefined))) {
      this.confirmations.say({
        icon: 'info',
        text: $localize`:@@follow.full:Ya sigues ${MAX_FOLLOWED}:max: carreteras, el máximo. Deja de seguir alguna para seguir esta.`,
      });
      return;
    }
    if (was) {
      this.confirmations.say({
        text: $localize`:@@follow.saidStopped:Ya no sigues la ${road}:road:`,
        action: {
          label: $localize`:@@common.undo:Deshacer`,
          run: () => void this.alerts.refollow(was, at),
        },
      });
    } else {
      // The moment a road matters to someone is the moment to offer its notifications: with them
      // on already, the road has joined them, and what is left to see is the list it is in.
      this.confirmations.say({
        icon: 'star-filled',
        text: this.followedText(),
        action: this.followed.alert()
          ? { label: $localize`:@@follow.seeMine:Ver tus carreteras`, path: '/' }
          : {
              label: $localize`:@@alerts.enable:Activar notificaciones`,
              run: () => this.alertSettings.show(),
            },
      });
    }
  }

  protected wayName(way: Way): string {
    return wayLabel(way, this.towns());
  }

  /** Follows the road one way, or both (undefined), and says which it is now. */
  protected async changeWay(way: Way | undefined): Promise<void> {
    this.close(true);
    if (way === this.followedWay()) {
      return;
    }
    await this.alerts.setWay(this.road(), way);
    this.confirmations.say({
      icon: 'star-filled',
      text: $localize`:@@follow.saidWay:Sigues la ${this.road()}:road: · ${way ? this.wayName(way) : BOTH_WAYS()}:way:`,
    });
  }

  /** Follows the whole of a road followed along a stretch, in the way it had, and says so. */
  protected async followWhole(): Promise<void> {
    this.close(true);
    await this.alerts.followWhole(this.road());
    this.confirmations.say({
      icon: 'star-filled',
      text: $localize`:@@follow.saidWhole:Sigues toda la ${this.road()}:road:`,
    });
  }

  /** "Sigues la AP-8", with the way when it is followed in one. */
  private followedText(): string {
    const road = this.road();
    const way = this.followedWay();
    return way
      ? $localize`:@@follow.saidWay:Sigues la ${road}:road: · ${this.wayName(way)}:way:`
      : $localize`:@@follow.said:Sigues la ${road}:road:`;
  }

  /** Closes what is open under the button; the keyboard goes back to the button it came from. */
  protected close(refocus = false): void {
    if (this.open()) {
      this.open.set(false);
      if (refocus) {
        this.opener()?.nativeElement.focus();
      }
    }
  }

  /**
   * Escape closes what is open wherever the focus is: Safari leaves none on a button that is
   * clicked, and the key pressed next was not heard in here. The keyboard goes back to the button,
   * unless it has gone on to something else on the page meanwhile.
   */
  protected closeAtEscape(): void {
    const host = this.host.nativeElement;
    const focused = host.ownerDocument.activeElement;
    this.close(!focused || host.contains(focused) || focused.contains(host));
  }

  protected closeFromOutside(event: Event): void {
    if (this.open() && !this.host.nativeElement.contains(event.target as Node)) {
      this.open.set(false);
    }
  }
}

const BOTH_WAYS = () => $localize`:@@follow.bothWays:Los dos sentidos`;
