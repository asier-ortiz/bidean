import {
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { Road } from '../../api/models';
import { MAX_LEGS, MAX_NAME, Leg, Trip, normaliseLeg } from '../../core/trips';
import { parseRoadCode } from '../../core/road-code';
import { roadEnds } from '../../core/road-finder';
import { Icon } from '../../shared/icon';

interface Row {
  road: string;
  from: string;
  to: string;
}

export interface TripDraft {
  /** Set when editing a saved trip. */
  id?: string;
  name: string;
  legs: Leg[];
}

/** Creates or edits a trip: a name and up to eight stretches of road. */
@Component({
  selector: 'bd-trip-editor',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trip-editor.html',
  styleUrl: './trip-editor.scss',
})
export class TripEditor {
  /** The trip being edited, or the stretches to start a new one with. */
  readonly initial = input<Trip | TripDraft | null>(null);
  /** The road catalogue, to suggest codes and kilometres. */
  readonly roads = input<Road[]>([]);

  readonly saved = output<TripDraft>();
  readonly cancelled = output<void>();

  protected readonly maxName = MAX_NAME;
  protected readonly maxLegs = MAX_LEGS;
  protected readonly name = signal('');
  protected readonly rows = signal<Row[]>([{ road: '', from: '', to: '' }]);
  protected readonly editing = computed(() => !!this.initial()?.id);

  /** Shown beside each code in the suggestions, to tell the roads apart. */
  protected readonly ends = roadEnds;

  private readonly byCode = computed(() => new Map(this.roads().map((road) => [road.code, road])));

  protected readonly legs = computed(() =>
    this.rows().map((row) =>
      row.road.trim() === '' ? undefined : normaliseLeg(row.road, number(row.from), number(row.to)),
    ),
  );
  protected readonly valid = computed(
    () => this.legs().some((leg) => leg) && this.legs().every((leg) => leg !== null),
  );

  constructor() {
    effect(() => {
      const initial = this.initial();
      untracked(() => {
        this.name.set(initial?.name ?? '');
        this.rows.set(
          initial && initial.legs.length > 0
            ? initial.legs.map((leg) => ({
                road: leg.road,
                from: leg.from?.toString() ?? '',
                to: leg.to?.toString() ?? '',
              }))
            : [{ road: '', from: '', to: '' }],
        );
      });
    });
  }

  protected update(index: number, field: keyof Row, value: string): void {
    this.rows.update((rows) =>
      rows.map((row, i) => (i === index ? { ...row, [field]: value } : row)),
    );
  }

  protected addRow(): void {
    this.rows.update((rows) => [...rows, { road: '', from: '', to: '' }]);
  }

  protected removeRow(index: number): void {
    this.rows.update((rows) => (rows.length === 1 ? rows : rows.filter((_, i) => i !== index)));
  }

  /** The road's known kilometres, as placeholders. */
  protected range(row: Row): Road | undefined {
    const code = parseRoadCode(row.road);
    return code ? this.byCode().get(code) : undefined;
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (!this.valid()) {
      return;
    }
    this.saved.emit({
      id: this.initial()?.id,
      name: this.name(),
      legs: this.legs().filter((leg): leg is Leg => !!leg),
    });
  }
}

function number(text: string): number | null {
  const value = text.trim().replace(',', '.');
  return value === '' ? null : Number(value);
}
