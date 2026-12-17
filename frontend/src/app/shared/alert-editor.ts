import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  output,
  signal,
} from '@angular/core';
import { DEFAULT_ALERT, RoadAlerts } from '../core/alerts';
import { weekdayNames } from '../core/history-charts';
import { currentLang } from '../core/locale';
import { FollowedRoads } from '../core/followed-roads';
import { AlertSchedule } from '../core/legs';
import { Icon } from './icon';

/**
 * When to be told about the followed roads, which share one schedule: days, hours and whether to
 * hear when an incident clears.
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
  protected readonly message = signal<'saved' | 'removed' | 'tested' | 'failed' | null>(null);

  protected readonly valid = computed(() => this.days().length > 0 && !!this.from() && !!this.to());

  ngOnInit(): void {
    const alert = this.initial();
    this.days.set([...alert.days]);
    this.from.set(alert.from);
    this.to.set(alert.to);
    this.cleared.set(alert.cleared);
    this.alerts.prepare();
  }

  protected toggleDay(day: number): void {
    this.days.update((days) =>
      days.includes(day) ? days.filter((d) => d !== day) : [...days, day].sort(),
    );
  }

  protected async save(): Promise<void> {
    await this.run('saved', () =>
      this.apply({
        days: this.days(),
        from: this.from(),
        to: this.to(),
        cleared: this.cleared(),
      }),
    );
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

  private async run(
    success: 'saved' | 'removed' | 'tested',
    action: () => Promise<void>,
  ): Promise<void> {
    this.message.set(null);
    try {
      await action();
      this.message.set(success);
    } catch {
      this.message.set('failed');
    }
  }
}
