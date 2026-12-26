import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { AlertSettings } from '../core/alert-settings';
import { alertSummaryParts } from '../core/alerts';
import { FollowedRoads } from '../core/followed-roads';
import { weekdayNames } from '../core/history-charts';
import { currentLang } from '../core/locale';
import { Icon } from './icon';

/**
 * The followed roads' notifications, wherever a followed road is: off, it offers to turn them on;
 * on, it says when they come ("lun–vie 07:00–09:30"). Either way it opens their settings. It waits
 * for the stored roads to be read, as the button that follows a road does.
 */
@Component({
  selector: 'bd-alert-button',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (followed.loaded()) {
      @if (summary(); as summary) {
        <button
          type="button"
          class="on"
          [class.compact]="compact()"
          aria-haspopup="dialog"
          [attr.aria-label]="compact() ? label() : null"
          [title]="label()"
          (click)="settings.show()"
        >
          <bd-icon name="notifications-active" />
          @if (!compact()) {
            <!-- The space is for whoever hears the button read out: nothing draws it. -->
            <span class="visually-hidden" i18n="@@home.roadsAlertsOn">Notificaciones:</span>&ngsp;
            <!-- The hours of the way back go under those of the way out where both do not fit. -->
            <span class="hours">
              @for (part of parts(); track $index) {
                <span>{{ part }}</span>
                @if (!$last) {
                  <ng-container>&ngsp;</ng-container>
                }
              }
            </span>
          }
        </button>
      } @else {
        <button type="button" class="off" aria-haspopup="dialog" (click)="settings.show()">
          <bd-icon name="notifications" />
          <span i18n="@@alerts.enable">Activar notificaciones</span>
        </button>
      }
    }
  `,
  styles: `
    :host {
      display: inline-flex;
    }
    // As tall and as edged as the buttons it stands beside, on a road's page: the one that follows
    // the road and the one that shares it.
    button {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      gap: 0.35rem;
      box-sizing: border-box;
      min-height: var(--bd-target);
      padding: 0.45rem 0.9rem;
      border: 1px solid var(--bd-control-edge);
      border-radius: 999px;
      background: none;
      color: var(--mat-sys-primary);
      font: var(--mat-sys-label-large);
      cursor: pointer;

      &:hover,
      &:focus-visible {
        background: var(--mat-sys-surface-container-high);
      }
    }
    // On, beside the home page's heading, it only says when they come: no edge, and the height the
    // room kept for the heading before the first paint counts on (theme.js).
    .on:not(.compact) {
      min-height: 2.5rem;
      padding: 0 0.75rem;
      border: 0;
    }
    // Two lines of them are as tall as the button, and no taller.
    .hours {
      display: flex;
      flex-wrap: wrap;
      justify-content: flex-end;
      gap: 0 0.3em;
      line-height: 1.25rem;
      text-align: end;

      span {
        white-space: nowrap;
      }
    }
    // On, where the hours would not fit: the bell in a circle.
    .on.compact {
      width: max(2.25rem, var(--bd-target));
      padding: 0;
      aspect-ratio: 1;
    }
  `,
})
export class AlertButton {
  /** Only the bell once they are on, where the hours would not fit: beside a road's other buttons. */
  readonly compact = input(false);

  protected readonly followed = inject(FollowedRoads);
  protected readonly settings = inject(AlertSettings);
  private readonly weekdays = weekdayNames(currentLang());

  /** "lun–vie 07:00–09:30" while they are on, and "y 17:00–19:30" with a way back. */
  protected readonly parts = computed(() => {
    const alert = this.followed.alert();
    return alert ? alertSummaryParts(alert, this.weekdays) : [];
  });
  protected readonly summary = computed(() => this.parts().join(' ') || null);

  /** What the bell alone stands for, said to whoever cannot see the hours beside it. */
  protected readonly label = computed(
    () => $localize`:@@alerts.onLabel:Notificaciones: ${this.summary() ?? ''}:when:`,
  );
}
