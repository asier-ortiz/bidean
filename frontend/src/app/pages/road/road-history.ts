import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Api } from '../../api/api';
import { historyCoverage } from '../../api/fn/history/history-coverage';
import { roadHistory } from '../../api/fn/history/road-history';
import { durations } from '../../api/fn/incidents/durations';
import { seenOnRoad } from '../../api/fn/incidents/seen-on-road';
import { KmCount, TypicalDuration } from '../../api/models';
import { DARK_CHARTS, LIGHT_CHARTS } from '../../core/chart-colors';
import { Formats } from '../../core/format';
import {
  hourChart,
  kilometreChart,
  kilometreRange,
  monthChart,
  monthLabel,
  monthRange,
  weekdayNames,
} from '../../core/history-charts';
import { INCIDENT_TYPES } from '../../core/incidents';
import { currentLang } from '../../core/locale';
import { narrowScreen } from '../../core/narrow';
import { Theme } from '../../core/theme';
import { Chart } from '../../shared/chart';
import { HeatScale } from '../../shared/heat-scale';
import { CoverageNote } from '../../shared/coverage-note';

/** Durations are only shown from this many measured incidents: fewer say little. */
export const MIN_SAMPLES = 10;

/**
 * What the history says about one road: where on it incidents happen, when, month by month, and how
 * long they usually last. Loaded when it scrolls into view.
 */
@Component({
  selector: 'bd-road-history',
  imports: [Chart, CoverageNote, HeatScale],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './road-history.html',
  styleUrl: './road-history.scss',
})
export class RoadHistory {
  readonly road = input.required<string>();
  /**
   * Whether the Traffic Directorate's history records the road. Where it does not (the AP-8, the
   * GI-20…), its few incidents would pass for the road's whole past: the section says so and shows
   * what Bidean itself has seen published on the road.
   */
  readonly inHistory = input(true);
  /** How many incidents the history holds of the road, since 2021. */
  readonly pastIncidents = input(0);

  private readonly api = inject(Api);
  private readonly theme = inject(Theme);
  protected readonly lang = currentLang();
  protected readonly formats = new Formats(this.lang);

  /** The last year, or everything since the history begins. */
  protected readonly period = signal<'year' | 'all'>('year');

  protected readonly coverage = rxResource({ stream: () => this.api.invoke(historyCoverage) });
  protected readonly history = rxResource({
    params: () =>
      this.inHistory()
        ? {
            road: this.road(),
            from:
              this.period() === 'all' && this.coverage.hasValue()
                ? (this.coverage.value().firstDay ?? undefined)
                : undefined,
          }
        : undefined,
    stream: ({ params }) => this.api.invoke(roadHistory, params),
  });
  /** Bidean's own record of the road, for the roads the history leaves out. */
  protected readonly seen = rxResource({
    params: () => (this.inHistory() ? undefined : this.road()),
    stream: ({ params }) => this.api.invoke(seenOnRoad, { road: params }),
  });
  private readonly durationList = rxResource({
    params: () => this.road(),
    stream: ({ params }) => this.api.invoke(durations, { road: params }),
  });

  protected readonly data = computed(() => (this.history.hasValue() ? this.history.value() : null));
  private readonly colors = computed(() => (this.theme.dark() ? DARK_CHARTS : LIGHT_CHARTS));
  /** On a phone the hours heatmap runs down the screen, a row an hour. */
  protected readonly narrow = narrowScreen();

  protected readonly seenTiles = computed(() => {
    if (!this.seen.hasValue()) {
      return null;
    }
    const { incidents, byType, since } = this.seen.value();
    return {
      incidents,
      accidents: byType['ACCIDENT'] ?? 0,
      roadworks: byType['ROADWORKS'] ?? 0,
      since: since ? this.formats.fullDate(since) : null,
    };
  });

  protected readonly total = computed(() =>
    Object.values(this.data()?.byType ?? {}).reduce((sum, count) => sum + count, 0),
  );
  protected readonly accidents = computed(() => this.data()?.byType['ACCIDENT'] ?? 0);
  protected readonly roadworks = computed(() => this.data()?.byType['ROADWORKS'] ?? 0);
  protected readonly unplanned = computed(() => this.total() - this.roadworks());

  /** The kilometres with most accidents, for the text that goes with the chart. */
  protected readonly blackSpots = computed(() =>
    [...(this.data()?.kilometres ?? [])]
      .filter((count) => count.accidents > 0)
      .sort((a, b) => b.accidents - a.accidents || a.km - b.km)
      .slice(0, 3),
  );

  protected readonly blackSpotText = computed(() => {
    const spots = this.blackSpots();
    if (spots.length === 0) {
      return null;
    }
    const list = spots.map((spot) => `km ${spot.km} (${spot.accidents})`).join(', ');
    return $localize`:@@history.blackSpots:Más accidentes en: ${list}:list:`;
  });

  protected readonly kmOptions = computed(() =>
    kilometreChart(
      this.data()?.kilometres ?? [],
      this.colors(),
      this.lang,
      {
        label: INCIDENT_TYPES.ACCIDENT.many,
        unit: $localize`:@@history.unit.accidents:accidentes`,
      },
      { label: OTHERS(), unit: $localize`:@@history.unit.others:otras incidencias` },
    ),
  );
  protected readonly hourOptions = computed(() =>
    hourChart(this.data()?.hours ?? [], this.colors(), this.lang, INCIDENTS(), {
      vertical: this.narrow(),
    }),
  );
  protected readonly monthOptions = computed(() =>
    monthChart(this.data()?.months ?? [], this.colors(), this.lang, INCIDENTS(), NO_DATA()),
  );

  protected readonly kmTable = computed<KmCount[]>(() =>
    kilometreRange(this.data()?.kilometres ?? []).filter(
      (count) => count.accidents + count.breakdowns + count.obstructions + count.other > 0,
    ),
  );
  protected readonly busiestHours = computed(() =>
    [...(this.data()?.hours ?? [])].sort((a, b) => b.count - a.count).slice(0, 5),
  );
  protected readonly monthTable = computed(() => monthRange(this.data()?.months ?? []));
  protected readonly weekdays = weekdayNames(this.lang);

  protected readonly durations = computed<TypicalDuration[]>(() =>
    this.durationList.hasValue() ? this.durationList.value() : [],
  );
  protected readonly trusted = computed(() =>
    this.durations().filter((duration) => duration.incidents >= MIN_SAMPLES),
  );
  protected readonly measured = computed(() =>
    this.durations().reduce((sum, duration) => sum + duration.incidents, 0),
  );
  protected readonly minSamples = MIN_SAMPLES;

  protected typeLabel(type: TypicalDuration['type']): string {
    return INCIDENT_TYPES[type].many;
  }

  protected month(month: string): string {
    return monthLabel(month, this.lang);
  }

  protected others(count: KmCount): number {
    return count.breakdowns + count.obstructions + count.other;
  }

  protected hourRange(hour: number): string {
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${pad(hour)}:00–${pad(hour + 1)}:00`;
  }
}

const OTHERS = () => $localize`:@@history.others:Otras incidencias`;
const INCIDENTS = () => $localize`:@@history.unit.incidents:incidencias`;
const NO_DATA = () => $localize`:@@history.noData:Sin datos publicados`;
