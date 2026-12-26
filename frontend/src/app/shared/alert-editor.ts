import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { DEFAULT_ALERT, DEFAULT_WAY_BACK, RoadAlerts } from '../core/alerts';
import { weekdayNames } from '../core/history-charts';
import { currentLang } from '../core/locale';
import { FollowedRoads } from '../core/followed-roads';
import { AlertSchedule } from '../core/legs';
import { Icon } from './icon';

/**
 * When to be told about the followed roads, which share one schedule: days, hours and whether to
 * hear when an incident clears. The way back may have hours of its own, in which a road followed one
 * way is watched the other way. Turned on for the first time, a notification is sent at once: it
 * shows what they look like, and that they reach this device.
 */
@Component({
  selector: 'bd-alert-editor',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './alert-editor.html',
  styleUrl: './alert-editor.scss',
})
export class AlertEditor implements OnInit {
  readonly closed = output<void>();

  protected readonly alerts = inject(RoadAlerts);
  protected readonly weekdays = weekdayNames(currentLang());

  private readonly followed = inject(FollowedRoads);

  /** The schedule in force, if any. */
  protected readonly alert = computed(() => this.followed.alert());
  private readonly initial = computed(() => this.alert() ?? DEFAULT_ALERT);
  protected readonly days = signal<number[]>([]);
  protected readonly from = signal('');
  protected readonly to = signal('');
  protected readonly cleared = signal(true);
  /** Whether the way back has hours of its own, and which. */
  protected readonly back = signal(false);
  protected readonly backFrom = signal('');
  protected readonly backTo = signal('');
  protected readonly reversed = signal(true);
  /** Whether any road is followed one way: only those can be watched the other way on the way back. */
  protected readonly oneWay = computed(() => this.followed.list().some((road) => road.way));
  protected readonly message = signal<'enabled' | 'saved' | 'removed' | 'tested' | 'failed' | null>(
    null,
  );

  protected readonly valid = computed(
    () =>
      this.days().length > 0 &&
      !!this.from() &&
      !!this.to() &&
      (!this.back() || (!!this.backFrom() && !!this.backTo())),
  );

  ngOnInit(): void {
    const alert = this.initial();
    this.days.set([...alert.days]);
    this.from.set(alert.from);
    this.to.set(alert.to);
    this.cleared.set(alert.cleared);
    // Without a way back, the evening it would most likely be is there as soon as it is asked for.
    const back = alert.back ?? DEFAULT_WAY_BACK;
    this.back.set(!!alert.back);
    this.backFrom.set(back.from);
    this.backTo.set(back.to);
    this.reversed.set(back.reversed);
    this.alerts.prepare();
  }

  protected toggleDay(day: number): void {
    this.days.update((days) =>
      days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort(),
    );
  }

  protected async save(): Promise<void> {
    const first = !this.alert();
    this.message.set(null);
    try {
      await this.apply({
        days: this.days(),
        from: this.from(),
        to: this.to(),
        cleared: this.cleared(),
        ...(this.back()
          ? { back: { from: this.backFrom(), to: this.backTo(), reversed: this.reversed() } }
          : {}),
      });
    } catch {
      this.message.set('failed');
      return;
    }
    if (!first) {
      this.message.set('saved');
      return;
    }
    // Nothing may happen on these roads for days: the first one is sent now, unasked. What it says
    // is said once, when it is known whether it went: should it not (the push service, or one test
    // too many), the notifications are saved all the same, and that is what is said.
    try {
      await this.alerts.test();
      this.message.set('enabled');
    } catch {
      this.message.set('saved');
    }
  }

  protected async remove(): Promise<void> {
    await this.run('removed', () => this.apply(null));
  }

  protected async test(): Promise<void> {
    await this.run('tested', () => this.alerts.test());
  }

  private apply(alert: AlertSchedule | null): Promise<void> {
    return this.alerts.setRoads(alert);
  }

  private async run(success: 'removed' | 'tested', action: () => Promise<void>): Promise<void> {
    this.message.set(null);
    try {
      await action();
      this.message.set(success);
    } catch {
      this.message.set('failed');
    }
  }
}
