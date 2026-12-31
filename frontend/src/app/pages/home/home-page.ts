import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Api } from '../../api/api';
import { plannedClosures } from '../../core/agenda';
import { cameras } from '../../api/fn/cameras/cameras';
import { passes } from '../../api/fn/mountain-passes/passes';
import { publishing, reloadCamerasEveryMinute } from '../../core/camera-snapshots';
import {
  INCIDENT_TYPES,
  IncidentType,
  closesRoad,
  isNews,
  shownFolded,
} from '../../core/incidents';
import { IncidentStore } from '../../core/incident-store';
import { LiveUpdates, reloadOnLiveRevision } from '../../core/live';
import { currentLang, pagePath } from '../../core/locale';
import { pageMemory } from '../../core/page-memory';
import { RoadCatalogue } from '../../core/road-catalogue';
import { RoadCourses } from '../../core/road-courses';
import { roadEnds } from '../../core/road-finder';
import { TownDirectory } from '../../core/towns';
import { WeatherWarnings } from '../../core/weather';
import { roadSlug } from '../../core/road-code';
import { Seo } from '../../core/seo';
import { FollowedRoads, stretchOf } from '../../core/followed-roads';
import { Formats } from '../../core/format';
import { Now } from '../../core/now';
import { restricted } from '../../core/passes';
import { FollowedLine, LiveMap } from '../../map/live-map';
import { DataUnavailable } from '../../shared/data-unavailable';
import { Icon } from '../../shared/icon';
import { IncidentCard } from '../../shared/incident-card';
import { RoadBadge } from '../../shared/road-badge';
import { RoadSearch } from '../../shared/road-search';
import { FollowedRoadsPanel } from './followed-roads-panel';
import { MainRoads } from './main-roads';
import { PlannedClosuresPanel } from './planned-closures-panel';
import { PassesLink } from '../../shared/passes-link';
import { ProvinceLinks } from './province-links';
import { RestrictedPassesPanel } from './restricted-passes-panel';
import { WeatherPanel } from './weather-panel';

/** The main corridors, offered as shortcuts under the search box when they have data. */
const MAIN_ROADS = [
  'AP-8',
  'A-8',
  'AP-68',
  'AP-1',
  'A-1',
  'N-1',
  'A-15',
  'N-622',
  'GI-20',
  'BI-30',
];

/** Home: search, what is happening across the Basque Country now, and the live map. */
@Component({
  selector: 'bd-home-page',
  imports: [
    DataUnavailable,
    FollowedRoadsPanel,
    Icon,
    IncidentCard,
    LiveMap,
    MainRoads,
    PlannedClosuresPanel,
    RoadBadge,
    PassesLink,
    ProvinceLinks,
    RestrictedPassesPanel,
    WeatherPanel,
    RoadSearch,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './home-page.html',
  styleUrl: './home-page.scss',
})
export class HomePage {
  private readonly api = inject(Api);
  private readonly now = inject(Now);
  private readonly lang = currentLang();
  private readonly formats = new Formats(this.lang);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));

  protected readonly store = inject(IncidentStore);
  private readonly live = inject(LiveUpdates);
  protected readonly followed = inject(FollowedRoads);
  protected readonly roadsPath = '/' + pagePath('roads', this.lang);
  protected readonly nearPath = '/' + pagePath('near', this.lang);
  protected readonly tripPath = '/' + pagePath('trip', this.lang);

  /** Only the map uses cameras, and the map only exists in the browser. */
  private readonly cameraList = rxResource({
    params: () => (this.browser ? true : undefined),
    stream: () => this.api.invoke(cameras),
  });

  /**
   * Where the roads the visitor follows run, for the map to draw them: asked for in the browser,
   * which is where the followed roads are known, and once per road. Of a road followed along a
   * stretch, that stretch alone: the rest of it is not theirs, and nothing on it reaches their list.
   */
  private readonly roadCourses = inject(RoadCourses);
  private readonly courses = rxResource({
    params: () =>
      this.browser && this.followed.loaded()
        ? this.followed.list().map((followed) => ({ road: followed.road, ...stretchOf(followed) }))
        : undefined,
    stream: ({ params }) => this.roadCourses.of(params),
  });
  /**
   * The followed roads the map draws, each as its list names it, for the map to name a line that is
   * pressed: by the stretch followed of it, or else by its ends. A road with no course known is not
   * among them.
   */
  protected readonly followedLines = computed<FollowedLine[]>(() => {
    const byCode = new Map(this.roads().map((road) => [road.code, road]));
    return (this.courses.hasValue() ? this.courses.value() : []).flatMap(({ road, course }) => {
      if (!course) {
        return [];
      }
      const stretch = this.followed.stretchOf(road);
      const ends = stretch
        ? this.formats.kmRange(stretch.from, stretch.to)
        : roadEnds(byCode.get(road) ?? { towns: [] });
      return [{ road, course, ends }];
    });
  });
  /** The followed road under the pointer in the list, which the map makes stand out. */
  protected readonly pointedRoad = signal<string | null>(null);

  protected readonly roads = inject(RoadCatalogue).list;
  protected readonly weather = inject(WeatherWarnings);
  private readonly townDirectory = inject(TownDirectory);
  protected readonly towns = this.townDirectory.list;
  protected readonly townsPending = this.townDirectory.pending;
  protected readonly incidentCollection = this.store.inForceCollection;
  /** The cameras that still publish. */
  private readonly passList = rxResource({ stream: () => this.api.invoke(passes) });
  /** How many passes the latest bulletin reports on: none out of season. */
  protected readonly passCount = computed(() =>
    this.passList.hasValue() ? this.passList.value().length : 0,
  );
  /** The mountain passes that ask for caution or chains, or are closed: none out of season. */
  protected readonly restrictedPasses = computed(() =>
    this.passList.hasValue() ? this.passList.value().filter(restricted) : [],
  );

  protected readonly cameraCollection = computed(() =>
    this.cameraList.hasValue()
      ? {
          type: 'FeatureCollection' as const,
          features: this.cameraList
            .value()
            .features.filter((camera) => publishing(camera, this.now.value())),
        }
      : null,
  );

  /**
   * The main roads, each with what is in force on it: the incidents that are news (accidents,
   * breakdowns, a closed road…) apart from the other roadworks, which are planned and would make a
   * road with twenty of them look in trouble.
   */
  protected readonly mainRoads = computed(() => {
    const byCode = new Map(this.roads().map((road) => [road.code, road]));
    const counts = new Map<string, { incidents: number; works: number }>();
    for (const incident of this.store.inForce()) {
      const road = incident.properties.road;
      if (road) {
        const count = counts.get(road) ?? { incidents: 0, works: 0 };
        if (isNews(incident)) {
          count.incidents++;
        } else {
          count.works++;
        }
        counts.set(road, count);
      }
    }
    return MAIN_ROADS.filter((code) => byCode.has(code)).map((code) => ({
      code,
      ...(counts.get(code) ?? { incidents: 0, works: 0 }),
    }));
  });

  /** How many incidents of each type are in force, most serious type first. */
  protected readonly counts = computed(() => {
    const counts = new Map<IncidentType, number>();
    for (const incident of this.incidentCollection()?.features ?? []) {
      counts.set(incident.properties.type, (counts.get(incident.properties.type) ?? 0) + 1);
    }
    return [...counts.entries()]
      .map(([type, count]) => ({ type, count, info: INCIDENT_TYPES[type] }))
      .sort((a, b) => a.info.rank - b.info.rank);
  });

  /** Everything but the roadworks that let traffic through: many, planned and rarely news. */
  protected readonly notable = computed(() =>
    (this.incidentCollection()?.features ?? []).filter(isNews),
  );

  private readonly memory = pageMemory<{ unfolded: boolean; agenda: boolean }>('bideanHome');
  /** On a busy afternoon there are thirty of them: past the most serious, the rest wait folded. */
  protected readonly unfolded = signal(this.memory.saved?.unfolded ?? false);
  /** Shown while folded: the most serious six, and every closed road if there are more. */
  private readonly kept = computed(() => shownFolded(this.notable(), closesRoad));
  protected readonly folded = computed(() => this.notable().length - this.kept());
  protected readonly notableShown = computed(() =>
    this.unfolded() ? this.notable() : this.notable().slice(0, this.kept()),
  );

  /** The roads announced to close in the coming days, by day. */
  protected readonly closures = computed(() =>
    plannedClosures(this.store.upcoming(), this.now.value()),
  );
  protected readonly agendaUnfolded = signal(this.memory.saved?.agenda ?? false);

  /** Roads with the most works in force. */
  protected readonly works = computed(() => {
    const perRoad = new Map<string, number>();
    for (const incident of this.incidentCollection()?.features ?? []) {
      const road = incident.properties.road;
      if (incident.properties.type === 'ROADWORKS' && road) {
        perRoad.set(road, (perRoad.get(road) ?? 0) + 1);
      }
    }
    return [...perRoad.entries()]
      .map(([road, count]) => ({ road, count }))
      .sort((a, b) => b.count - a.count || a.road.localeCompare(b.road))
      .slice(0, 8);
  });

  constructor() {
    this.memory.keep(() => ({ unfolded: this.unfolded(), agenda: this.agendaUnfolded() }));
    // Reloaded with the incidents, as the shared road catalogue is.
    reloadOnLiveRevision(() => this.passList.reload());
    reloadCamerasEveryMinute(() => this.cameraList.reload());

    inject(Seo).update({
      page: 'home',
      title: $localize`:@@home.title:Bidean · Las carreteras vascas, ahora`,
      description: $localize`:@@home.description:Accidentes, obras, cortes y cámaras de las carreteras de Euskadi en tiempo real, con datos oficiales. Notificaciones de tus carreteras, sin registro y sin anuncios.`,
    });
  }

  protected roadPath(code: string): string {
    return '/' + pagePath('road', this.lang, roadSlug(code));
  }

  /** Asks again for everything the page shows, as a reconnection of the live stream does. */
  protected retry(): void {
    this.live.catchUp();
  }
}
