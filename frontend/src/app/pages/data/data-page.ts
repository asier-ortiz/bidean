import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  PLATFORM_ID,
  afterRenderEffect,
  computed,
  inject,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Api } from '../../api/api';
import { historyCoverage } from '../../api/fn/history/history-coverage';
import { historyHexagons } from '../../api/fn/history/history-hexagons';
import { historyOverview } from '../../api/fn/history/history-overview';
import { MonthCount, Road } from '../../api/models';
import { DARK_CHARTS, LIGHT_CHARTS } from '../../core/chart-colors';
import { Formats } from '../../core/format';
import {
  busiestDays,
  busiestHours,
  calendarChart,
  calendarHeight,
  hourChart,
  monthChart,
  monthLabel,
  monthRange,
  weekdayNames,
  weekdayOf,
} from '../../core/history-charts';
import { INCIDENT_TYPES, IncidentType } from '../../core/incidents';
import { keptWhileLoading } from '../../core/kept';
import { currentLang, pagePath } from '../../core/locale';
import { RoadCatalogue } from '../../core/road-catalogue';
import { narrowScreen } from '../../core/narrow';
import { roadSlug } from '../../core/road-code';
import { Seo } from '../../core/seo';
import { Theme } from '../../core/theme';
import { HexagonMap } from '../../map/hexagon-map';
import { Chart } from '../../shared/chart';
import { CoverageNote } from '../../shared/coverage-note';
import { HeatScale } from '../../shared/heat-scale';
import { RoadBadge } from '../../shared/road-badge';
import { SwipeRow } from '../../shared/swipe-row';

/** The types a reader filters by; the rest are rare in the history. */
const TYPES: IncidentType[] = [
  'ACCIDENT',
  'BREAKDOWN',
  'OBSTRUCTION',
  'WEATHER',
  'ROADWORKS',
  'OTHER',
];

/**
 * The history of the Basque Country's roads since 2021, filtered by period and type through the URL
 * (?p=2024&t=ACCIDENT), so a view can be shared as a link.
 */
/** How many of the roads the history leaves out are named: the best known, for the rest to be guessed. */
const LEFT_OUT_NAMED = 4;

@Component({
  selector: 'bd-data-page',
  imports: [Chart, CoverageNote, HeatScale, HexagonMap, RoadBadge, RouterLink, SwipeRow],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './data-page.html',
  styleUrl: './data-page.scss',
})
export class DataPage {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly theme = inject(Theme);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  protected readonly lang = currentLang();
  protected readonly formats = new Formats(this.lang);
  protected readonly types = TYPES;
  protected readonly typeInfo = INCIDENT_TYPES;

  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap, { requireSync: true });

  protected readonly coverage = rxResource({ stream: () => this.api.invoke(historyCoverage) });

  /**
   * The roads the history leaves out although the live feed publishes their incidents (the AP-8, the
   * A-1, the GI-20…): the page's figures say nothing of them, and a reader who looks for the AP-8
   * among the roads with most incidents has to be told why it is not there. The few with most going
   * on are named, those with most cameras and incidents, which are the ones a reader would miss.
   */
  private readonly catalogue = inject(RoadCatalogue);
  protected readonly leftOut = computed(() => {
    const weight = (road: Road) => road.cameras + road.activeIncidents + road.pastIncidents;
    const roads = this.catalogue
      .list()
      .filter((road) => !road.inHistory)
      .sort((a, b) => weight(b) - weight(a));
    if (roads.length === 0) {
      return null;
    }
    const named = roads.slice(0, LEFT_OUT_NAMED).map((road) => road.code);
    return {
      names: new Intl.ListFormat(this.lang, { type: 'conjunction' }).format(named),
      others: roads.length > named.length,
    };
  });

  /** "year" for the last twelve months, a year such as "2024", or "all". */
  protected readonly period = computed(() => this.query().get('p') ?? 'year');
  protected readonly type = computed(() => {
    const type = this.query().get('t');
    return TYPES.find((candidate) => candidate === type) ?? null;
  });

  protected readonly years = computed(() => {
    const first = this.coverage.hasValue() ? this.coverage.value().firstDay : null;
    const last = this.coverage.hasValue() ? this.coverage.value().lastDay : null;
    if (!first || !last) {
      return [];
    }
    const years: string[] = [];
    for (let year = Number(last.slice(0, 4)); year >= Number(first.slice(0, 4)); year--) {
      years.push(String(year));
    }
    return years;
  });

  private readonly range = computed<{ from?: string; to?: string }>(() => {
    const period = this.period();
    if (/^\d{4}$/.test(period)) {
      return { from: `${period}-01-01`, to: `${period}-12-31` };
    }
    if (period === 'all' && this.coverage.hasValue() && this.coverage.value().firstDay) {
      return { from: this.coverage.value().firstDay! };
    }
    return {};
  });

  protected readonly overview = rxResource({
    params: () => ({ ...this.range(), type: this.type() ?? undefined }),
    stream: ({ params }) => this.api.invoke(historyOverview, params),
  });
  /** The map only exists in the browser. */
  protected readonly hexagons = rxResource({
    params: () => (this.browser ? { ...this.range(), type: this.type() ?? undefined } : undefined),
    stream: ({ params }) => this.api.invoke(historyHexagons, params),
  });

  /**
   * The figures, kept while another period or type of them loads: they stay, dimmed, where the page
   * would otherwise empty under its filters and fill again, and move with it.
   */
  protected readonly data = keptWhileLoading(this.overview);
  private readonly colors = computed(() => (this.theme.dark() ? DARK_CHARTS : LIGHT_CHARTS));
  /** On a phone the heatmaps run down the screen, where their marks have room. */
  protected readonly narrow = narrowScreen();

  protected readonly total = computed(() =>
    (this.data()?.days ?? []).reduce((sum, day) => sum + day.count, 0),
  );
  protected readonly accidents = computed(() => this.data()?.byType['ACCIDENT'] ?? 0);
  protected readonly topRoad = computed(() => this.data()?.roads[0] ?? null);
  protected readonly busiest = computed(() => this.busiestHours()[0] ?? null);
  protected readonly weekdays = weekdayNames(this.lang);
  protected readonly maxRoad = computed(() => this.data()?.roads[0]?.count ?? 1);

  /** A year or less fits a calendar; longer periods read better month by month. */
  protected readonly calendar = computed(() => {
    const data = this.data();
    if (!data) {
      return null;
    }
    const days = (Date.parse(data.to) - Date.parse(data.from)) / 86_400_000;
    return days <= 370
      ? calendarChart(data.days, data.from, data.to, this.colors(), this.lang, UNIT(), {
          vertical: this.narrow(),
        })
      : null;
  });
  /** Down a narrow screen the calendar is as tall as its weeks; across a wide one, as its CSS says. */
  protected readonly calendarHeight = computed(() => {
    const data = this.data();
    return data && this.narrow() ? calendarHeight(data.from, data.to) : null;
  });
  private readonly monthCounts = computed<MonthCount[]>(() => {
    const byMonth = new Map<string, number>();
    for (const day of this.data()?.days ?? []) {
      const month = day.day.slice(0, 7);
      byMonth.set(month, (byMonth.get(month) ?? 0) + day.count);
    }
    return [...byMonth.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, incidents]) => ({ month, incidents, accidents: 0 }));
  });
  protected readonly months = computed(() =>
    monthChart(this.monthCounts(), this.colors(), this.lang, UNIT(), NO_DATA()),
  );

  /**
   * What the charts say, in a few rows under each: nothing on the page depends on reading a colour
   * or hovering a mark. The calendar's busiest days, every month of a longer period, and the hours
   * of the week with most incidents.
   */
  protected readonly busiestDays = computed(() => busiestDays(this.data()?.days ?? []));
  protected readonly monthTable = computed(() => monthRange(this.monthCounts()));
  protected readonly busiestHours = computed(() => busiestHours(this.data()?.hours ?? []));
  protected readonly hours = computed(() =>
    hourChart(this.data()?.hours ?? [], this.colors(), this.lang, UNIT(), {
      vertical: this.narrow(),
    }),
  );

  constructor() {
    // On a phone each filter is a row that scrolls sideways: the chosen chip is brought into it.
    const host = inject(ElementRef<HTMLElement>).nativeElement as HTMLElement;
    afterRenderEffect(() => {
      this.period();
      this.type();
      this.years();
      for (const chip of host.querySelectorAll<HTMLElement>('.chips [aria-pressed="true"]')) {
        const row = chip.parentElement!;
        if (row.scrollWidth > row.clientWidth) {
          row.scrollLeft = chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2;
        }
      }
    });

    inject(Seo).update({
      page: 'data',
      title: $localize`:@@data.title:Datos: el histórico de las carreteras vascas`,
      description: $localize`:@@data.description:Dónde y cuándo ocurren los accidentes, las averías y las obras en las carreteras de Euskadi desde 2021, con los datos de la Dirección de Tráfico.`,
    });
  }

  protected select(period: string | null, type: IncidentType | null | undefined): void {
    void this.router.navigate([], {
      queryParams: {
        p: period === 'year' ? null : (period ?? this.query().get('p')),
        t: type === undefined ? this.query().get('t') : type,
      },
      replaceUrl: true,
    });
  }

  protected roadPath(road: string): string {
    return '/' + pagePath('road', this.lang, roadSlug(road));
  }

  protected hourRange(hour: number): string {
    const pad = (value: number) => String(value).padStart(2, '0');
    return `${pad(hour)}:00–${pad(hour + 1)}:00`;
  }

  /** "sáb 14 feb 2026": its weekday first, which is what tells a day of traffic from another. */
  protected dayLabel(day: string): string {
    return `${this.weekdays[weekdayOf(day) - 1]} ${this.formats.fullDate(day)}`;
  }

  protected month(month: string): string {
    return monthLabel(month, this.lang);
  }
}

const UNIT = () => $localize`:@@history.unit.incidents:incidencias`;
const NO_DATA = () => $localize`:@@history.noData:Sin datos publicados`;
