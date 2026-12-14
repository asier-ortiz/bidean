import {
  ChangeDetectionStrategy,
  Component,
  OnInit,
  computed,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { DEFAULT_ALERT, TripAlerts } from '../../core/alerts';
import { weekdayNames } from '../../core/history-charts';
import { currentLang } from '../../core/locale';
import { Trip } from '../../core/trips';
import { Icon } from '../../shared/icon';

/** When to be told about a trip: days, hours and whether to hear when it clears. */
@Component({
  selector: 'bd-trip-alert-editor',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trip-alert-editor.html',
  styleUrl: './trip-alert-editor.scss',
})
export class TripAlertEditor implements OnInit {
  readonly trip = input.required<Trip>();
  readonly closed = output<void>();

  protected readonly alerts = inject(TripAlerts);
  protected readonly weekdays = weekdayNames(currentLang());

  private readonly initial = computed(() => this.trip().alert ?? DEFAULT_ALERT);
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
      this.alerts.set(this.trip(), {
        days: this.days(),
        from: this.from(),
        to: this.to(),
        cleared: this.cleared(),
      }),
    );
  }

  protected async remove(): Promise<void> {
    await this.run('removed', () => this.alerts.set(this.trip(), null));
  }

  protected async test(): Promise<void> {
    await this.run('tested', () => this.alerts.test());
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
