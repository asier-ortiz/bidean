import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { rxResource } from '@angular/core/rxjs-interop';
import { Api } from '../../api/api';
import { historyCoverage } from '../../api/fn/history/history-coverage';
import { roadHistory } from '../../api/fn/history/road-history';
import { durations } from '../../api/fn/incidents/durations';
import { seenOnRoad } from '../../api/fn/incidents/seen-on-road';
import { KmCount, TypicalDuration } from '../../api/models';
import { DARK_CHARTS, LIGHT_CHARTS } from '../../core/chart-colors';
import { Formats } from '../../core/format';
import { Now } from '../../core/now';
import {
  busiestHours,
  hourChart,
  kilometreChart,
  kilometreRange,
  kilometreStretches,
  monthChart,
  monthLabel,
  monthRange,
  weekdayNames,
} from '../../core/history-charts';
import { INCIDENT_TYPES } from '../../core/incidents';
import { keptWhileLoading } from '../../core/kept';
import { currentLang } from '../../core/locale';
import { narrowScreen } from '../../core/narrow';
import { Theme } from '../../core/theme';
import { Chart } from '../../shared/chart';
import { HeatScale } from '../../shared/heat-scale';
import { CoverageNote } from '../../shared/coverage-note';
import { Icon } from '../../shared/icon';

/** Durations are only shown from this many measured incidents: fewer say little. */
export const MIN_SAMPLES = 10;

/**
 * Bidean's own record of a road is drawn as charts from this many incidents, roadworks apart: fewer
 * are a handful of dots that would pass for where and when things happen on it.
 */
export const ENOUGH_FOR_CHARTS = 30;

/**
 * Days and hours are compared only once Bidean has watched for this long. In its first days a record
 * has seen some weekdays once and others never, and would show quiet Fridays that it simply has not
 * lived through yet.
 */
export const WEEKS_TO_COMPARE_DAYS = 4;

/** The least room a bar of the kilometre chart needs to show, its gap and its edges included. */
const KM_BAR_PX = 6;
/** What of the section's width the chart does not draw bars on: its card's padding and its axis. */
const CHART_MARGINS_PX = 70;

/**
 * What the history says about one road: where on it incidents happen, when, month by month, and how
 * long they usually last. Where the history leaves the road out, where and when come from Bidean's
 * own record of it instead, once that holds enough. Loaded when it scrolls into view.
 */
@Component({
  selector: 'bd-road-history',
  imports: [Chart, CoverageNote, HeatScale, Icon, NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  // Escape closes what the durations measure wherever the focus is, as it closes the map's legend:
  // Safari leaves none on a button that is clicked.
  host: { '(document:keydown.escape)': 'durationsHelp.set(false)' },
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
  private readonly now = inject(Now);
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

  /**
   * The road's history, kept while another period of it loads: its figures and charts stay, dimmed,
   * where the section would otherwise empty and fill again, and the page move with it.
   */
  protected readonly data = keptWhileLoading(this.history, () => this.road());
  private readonly colors = computed(() => (this.theme.dark() ? DARK_CHARTS : LIGHT_CHARTS));
  /** On a phone the hours heatmap runs down the screen, a row an hour. */
  protected readonly narrow = narrowScreen();
  /** The section's width, for the kilometre chart to know how many bars it has room for. */
  private readonly width = signal(1200);
  private readonly kmBars = computed(() =>
    Math.max(10, Math.floor((this.width() - CHART_MARGINS_PX) / KM_BAR_PX)),
  );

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

  /** How many incidents of Bidean's own record have begun on the road, roadworks apart. */
  protected readonly ownUnplanned = computed(() =>
    this.seen.hasValue() ? this.seen.value().hours.reduce((sum, hour) => sum + hour.count, 0) : 0,
  );
  protected readonly enoughForCharts = ENOUGH_FOR_CHARTS;
  /** Bidean's own record, once it holds enough to be drawn. */
  protected readonly ownCharts = computed(() =>
    this.seen.hasValue() && this.ownUnplanned() >= ENOUGH_FOR_CHARTS ? this.seen.value() : null,
  );
  /** What "where" and "when" are drawn from: the history, or Bidean's own record where it has none. */
  private readonly charted = computed(() => (this.inHistory() ? this.data() : this.ownCharts()));
  /** For how long Bidean has watched the feed, in minutes. */
  private readonly watchedMinutes = computed(() => {
    const since = this.seen.hasValue() ? this.seen.value().since : null;
    return since ? (this.now.value() - Date.parse(since)) / 60_000 : 0;
  });
  /** Whether the own record has lived through every weekday often enough to compare them. */
  protected readonly ownDaysComparable = computed(
    () => this.watchedMinutes() >= WEEKS_TO_COMPARE_DAYS * 7 * 1440,
  );
  /** The day the own record will have lived through every weekday often enough: "10 ene 2027". */
  protected readonly comparableFrom = computed(() => {
    const since = this.seen.hasValue() ? this.seen.value().since : null;
    return since
      ? this.formats.fullDate(
          new Date(Date.parse(since) + WEEKS_TO_COMPARE_DAYS * 7 * 86_400_000).toISOString(),
        )
      : '';
  });

  protected readonly total = computed(() =>
    Object.values(this.data()?.byType ?? {}).reduce((sum, count) => sum + count, 0),
  );
  protected readonly accidents = computed(() => this.data()?.byType['ACCIDENT'] ?? 0);
  protected readonly roadworks = computed(() => this.data()?.byType['ROADWORKS'] ?? 0);
  protected readonly unplanned = computed(() => this.total() - this.roadworks());

  /**
   * The kilometres with most accidents, for the text that goes with the chart. One accident does not
   * make a kilometre stand out: a road with one here and one there has no black spot to name.
   */
  protected readonly blackSpots = computed(() =>
    [...(this.charted()?.kilometres ?? [])]
      .filter((count) => count.accidents > 1)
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

  /** How many kilometres a bar of the chart stands for: more than one where a bar each would not fit. */
  protected readonly kmPerBar = computed(() => {
    const [first] = kilometreStretches(this.charted()?.kilometres ?? [], this.kmBars());
    return first ? first.to - first.from + 1 : 1;
  });
  protected readonly kmOptions = computed(() =>
    kilometreChart(
      this.charted()?.kilometres ?? [],
      this.colors(),
      this.lang,
      {
        label: INCIDENT_TYPES.ACCIDENT.many,
        unit: $localize`:@@history.unit.accidents:accidentes`,
      },
      { label: OTHERS(), unit: $localize`:@@history.unit.others:otras incidencias` },
      this.kmBars(),
    ),
  );
  protected readonly hourOptions = computed(() =>
    hourChart(this.charted()?.hours ?? [], this.colors(), this.lang, INCIDENTS(), {
      vertical: this.narrow(),
    }),
  );
  protected readonly monthOptions = computed(() =>
    monthChart(this.data()?.months ?? [], this.colors(), this.lang, INCIDENTS(), NO_DATA()),
  );

  protected readonly kmTable = computed<KmCount[]>(() =>
    kilometreRange(this.charted()?.kilometres ?? []).filter(
      (count) => count.accidents + count.breakdowns + count.obstructions + count.other > 0,
    ),
  );
  protected readonly busiestHours = computed(() => busiestHours(this.charted()?.hours ?? []));
  protected readonly monthTable = computed(() => monthRange(this.data()?.months ?? []));
  protected readonly weekdays = weekdayNames(this.lang);

  protected readonly durations = computed<TypicalDuration[]>(() =>
    this.durationList.hasValue() ? this.durationList.value() : [],
  );
  protected readonly trusted = computed(() =>
    this.durations().filter((duration) => duration.incidents >= MIN_SAMPLES),
  );
  /**
   * Whether what the durations measure is spelled out under their heading. The heading says how long
   * incidents last, as a driver would ask it; what is measured is how long they stay published.
   */
  protected readonly durationsHelp = signal(false);

  constructor() {
    const host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      if (typeof ResizeObserver === 'undefined') {
        return;
      }
      const observer = new ResizeObserver(([entry]) => this.width.set(entry.contentRect.width));
      observer.observe(host);
      destroyRef.onDestroy(() => observer.disconnect());
    });
  }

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
