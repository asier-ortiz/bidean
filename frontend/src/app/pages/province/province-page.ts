import {
  ChangeDetectionStrategy,
  Component,
  RESPONSE_INIT,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { Api } from '../../api/api';
import { cameras } from '../../api/fn/cameras/cameras';
import { activeIncidents } from '../../api/fn/incidents/active-incidents';
import { passes } from '../../api/fn/mountain-passes/passes';
import { province } from '../../api/fn/provinces/province';
import { roads } from '../../api/fn/roads/roads';
import {
  FeatureCollectionCameraProperties,
  FeatureCollectionIncidentProperties,
} from '../../api/models';
import { publishing, reloadCamerasEveryMinute } from '../../core/camera-snapshots';
import {
  INCIDENT_TYPES,
  Incident,
  byImportanceAt,
  isNews,
  mergeBothWays,
  shownFolded,
} from '../../core/incidents';
import { reloadOnLiveRevision } from '../../core/live';
import { currentLang, pagePath } from '../../core/locale';
import { Now } from '../../core/now';
import { pageMemory } from '../../core/page-memory';
import { restricted } from '../../core/passes';
import { roadGroup, roadSlug } from '../../core/road-code';
import { roadEnds } from '../../core/road-finder';
import { Seo } from '../../core/seo';
import { provinceName } from '../../core/provinces';
import { WeatherWarnings } from '../../core/weather';
import { LiveMap } from '../../map/live-map';
import { FollowButton } from '../../shared/follow-button';
import { Icon } from '../../shared/icon';
import { IncidentCard } from '../../shared/incident-card';
import { PassList } from '../../shared/pass-list';
import { PassesLink } from '../../shared/passes-link';
import { RoadBadge } from '../../shared/road-badge';
import { ShareButton } from '../../shared/share-button';
import { SkeletonCards } from '../../shared/skeleton-cards';
import { WeatherWarningList } from '../../shared/weather-warning-list';
import { TrafficLink } from '../../shared/traffic-link';

/** Roads listed before "show all": a province has two hundred, most of them between its villages. */
const ROADS_SHOWN = 8;

/** Towns listed before "show all": the largest, which most who come are looking for. */
const TOWNS_SHOWN = 12;

interface ProvinceRoad {
  code: string;
  ends: string | null;
  /** In force on this road within the province, most important first. */
  incidents: Incident[];
}

interface ProvinceTownRow {
  slug: string;
  name: string;
  /** How many incidents are in force within it. */
  incidents: number;
}

/**
 * The traffic in one province right now: its incidents, the works announced, its mountain passes
 * that ask something of a driver, its roads and its towns, each a way to its own page. What lies in
 * a province is what lies in its towns.
 */
@Component({
  selector: 'bd-province-page',
  imports: [
    FollowButton,
    Icon,
    IncidentCard,
    LiveMap,
    PassList,
    PassesLink,
    RoadBadge,
    RouterLink,
    ShareButton,
    SkeletonCards,
    TrafficLink,
    WeatherWarningList,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './province-page.html',
  styleUrl: './province-page.scss',
})
export class ProvincePage {
  /** The province's slug from the URL, bound by the router: its own, or another name it answers to. */
  readonly slug = input.required<string>();

  private readonly api = inject(Api);
  private readonly seo = inject(Seo);
  private readonly router = inject(Router);
  private readonly response = inject(RESPONSE_INIT, { optional: true });
  private readonly now = inject(Now);
  private readonly lang = currentLang();
  private readonly weather = inject(WeatherWarnings);

  protected readonly province = rxResource({
    params: () => this.slug(),
    stream: ({ params }) => this.api.invoke(province, { slug: params }),
  });
  protected readonly incidents = rxResource({
    params: () => this.slug(),
    stream: ({ params }) =>
      this.api.invoke(activeIncidents, { province: params, includeUpcoming: true }),
  });
  private readonly roadList = rxResource({
    params: () => this.slug(),
    stream: ({ params }) => this.api.invoke(roads, { province: params }),
  });
  private readonly cameraList = rxResource({
    params: () => this.slug(),
    stream: ({ params }) => this.api.invoke(cameras, { province: params }),
  });
  /** Every pass, as the page of them all asks: a province's are told by the province each says. */
  private readonly passList = rxResource({ stream: () => this.api.invoke(passes) });

  protected readonly notFound = computed(() => {
    const error = this.province.error();
    return error instanceof HttpErrorResponse && error.status === 404;
  });

  private readonly which = computed(() =>
    this.province.hasValue() ? this.province.value().province : null,
  );
  protected readonly name = computed(() => {
    const which = this.which();
    return which ? provinceName(which) : null;
  });

  /** Euskalmet's warnings for the province's zones. */
  protected readonly warnings = computed(() => this.weather.in(this.which()));

  protected readonly incidentCollection = computed(() =>
    this.incidents.hasValue() ? this.incidents.value() : null,
  );
  /** Still to come for the first time: shapes keep the cards' room meanwhile. */
  protected readonly incidentsPending = computed(
    () => !this.incidents.hasValue() && !this.incidents.error(),
  );
  /** One incident published once per carriageway is one card, in both ways. */
  private readonly merged = computed(
    () => mergeBothWays(this.incidentCollection()?.features ?? []).incidents,
  );
  protected readonly inForce = computed(() =>
    this.merged()
      .filter((incident) => !incident.properties.upcoming)
      .sort(byImportanceAt(this.now.value())),
  );
  protected readonly upcoming = computed(() =>
    this.merged()
      .filter((incident) => incident.properties.upcoming)
      .sort((a, b) => a.properties.validFrom.localeCompare(b.properties.validFrom)),
  );

  /** What the visitor unfolded, which Back brings back: all of it folded on another province. */
  private readonly memory = pageMemory<{ unfolded: boolean; roads: boolean; towns: boolean }>(
    'bideanProvince',
  );

  /** Works that hold nothing up are folded past the first cards; what is news is always shown. */
  private readonly kept = computed(() => shownFolded(this.inForce(), isNews));
  protected readonly unfolded = linkedSignal({
    source: this.slug,
    computation: () => this.memory.saved?.unfolded ?? false,
  });
  protected readonly inForceShown = computed(() =>
    this.unfolded() ? this.inForce() : this.inForce().slice(0, this.kept()),
  );
  protected readonly folded = computed(() => this.inForce().length - this.kept());

  /** The most serious incident in force sets the colour of the status line. */
  protected readonly worst = computed<Incident | undefined>(() => this.inForce()[0]);
  protected readonly worstType = computed(() => {
    const worst = this.worst();
    return worst ? INCIDENT_TYPES[worst.properties.type] : null;
  });
  protected readonly upcomingNote = computed(() => {
    const count = this.upcoming().length;
    return count === 1
      ? $localize`:@@road.upcoming.one:1 programada`
      : $localize`:@@road.upcoming.many:${count}:count: programadas`;
  });

  /** The province's passes the latest bulletin reports on: none out of season. */
  private readonly provincePasses = computed(() => {
    const which = this.which();
    return this.passList.hasValue() && which
      ? this.passList.value().filter((pass) => pass.province === which)
      : [];
  });
  protected readonly passCount = computed(() => this.provincePasses().length);
  /** Those that ask for caution or chains, or are closed, the most restrictive first. */
  protected readonly restrictedPasses = computed(() => this.provincePasses().filter(restricted));

  /**
   * The roads through the province: those with something on them here first, the worst first; then
   * motorways and national roads before the provinces' own, each in the catalogue's order.
   */
  protected readonly roads = computed<ProvinceRoad[]>(() => {
    const through = this.roadList.hasValue() ? this.roadList.value() : [];
    const order = new Map(through.map((road, index) => [road.code, index]));
    const worstFirst = this.inForce();
    return through
      .map((road) => ({
        code: road.code,
        ends: roadEnds(road),
        incidents: worstFirst.filter((incident) => incident.properties.road === road.code),
      }))
      .sort(
        (a, b) =>
          rank(a, worstFirst) - rank(b, worstFirst) ||
          network(a.code) - network(b.code) ||
          order.get(a.code)! - order.get(b.code)!,
      );
  });
  protected readonly allRoads = linkedSignal({
    source: this.slug,
    computation: () => this.memory.saved?.roads ?? false,
  });
  protected readonly roadsShown = computed(() =>
    this.allRoads() ? this.roads() : this.roads().slice(0, ROADS_SHOWN),
  );

  /** Its towns, the largest first, each with how much is in force within it. */
  protected readonly towns = computed<ProvinceTownRow[]>(() => {
    const within = new Map<string, number>();
    for (const incident of this.inForce()) {
      for (const town of incident.properties.towns) {
        within.set(town, (within.get(town) ?? 0) + 1);
      }
    }
    return (this.province.hasValue() ? this.province.value().towns : [])
      .map((town, index) => ({ town, index }))
      .sort((a, b) => (b.town.population ?? 0) - (a.town.population ?? 0) || a.index - b.index)
      .map(({ town }) => ({
        slug: town.slug,
        name: town.name,
        incidents: within.get(town.slug) ?? 0,
      }));
  });
  protected readonly allTowns = linkedSignal({
    source: this.slug,
    computation: () => this.memory.saved?.towns ?? false,
  });
  protected readonly townsShown = computed(() =>
    this.allTowns() ? this.towns() : this.towns().slice(0, TOWNS_SHOWN),
  );

  /** The cameras that still publish, for the map: a province has too many for a grid. */
  private readonly cameraFeatures = computed(() =>
    (this.cameraList.hasValue() ? this.cameraList.value().features : []).filter((camera) =>
      publishing(camera, this.now.value()),
    ),
  );

  /** What the map shows: what is in force in the province, its cameras, its passes and its limit. */
  protected readonly mapIncidents = computed<FeatureCollectionIncidentProperties | null>(() =>
    this.incidentCollection()
      ? {
          type: 'FeatureCollection',
          features: this.inForce().filter((incident) => incident.geometry !== null),
        }
      : null,
  );
  protected readonly mapCameras = computed<FeatureCollectionCameraProperties | null>(() =>
    this.cameraList.hasValue()
      ? { type: 'FeatureCollection', features: this.cameraFeatures() }
      : null,
  );
  /** Undefined until the province has been read, for the map to frame it only once. */
  protected readonly bounds = computed(() =>
    this.province.hasValue()
      ? this.province.value().bounds
      : this.province.isLoading()
        ? undefined
        : null,
  );
  protected readonly outline = computed(() =>
    this.province.hasValue() ? this.province.value().outline : null,
  );

  protected readonly shareTitle = computed(
    () => $localize`:@@province.shareTitle:Tráfico en ${this.name() ?? ''}:province:`,
  );
  protected readonly shareText = computed(
    () =>
      $localize`:@@province.shareText:El tráfico en ${this.name() ?? ''}:province: ahora, en Bidean`,
  );

  protected readonly passesPath = '/' + pagePath('passes', this.lang);
  /** Where the page of the passes lists this province's. */
  protected readonly passesFragment = computed(() => `province-${this.which() ?? ''}`);

  constructor() {
    this.memory.keep(() => ({
      unfolded: this.unfolded(),
      roads: this.allRoads(),
      towns: this.allTowns(),
    }));
    reloadOnLiveRevision(() => {
      this.incidents.reload();
      this.roadList.reload();
    });
    reloadCamerasEveryMinute(() => this.cameraList.reload());

    // A province reached under another of its names (/provincia/alava) is shown at its own address.
    effect(() => {
      if (this.province.hasValue() && this.province.value().slug !== this.slug()) {
        void this.router.navigateByUrl(
          '/' + pagePath('province', this.lang, this.province.value().slug),
          { replaceUrl: true },
        );
      }
    });

    effect(() => {
      if (this.notFound()) {
        this.seo.notFound($localize`:@@province.notFound.pageTitle:Provincia desconocida`);
        if (this.response) {
          this.response.status = 404;
        }
        return;
      }
      const name = this.name();
      if (name === null) {
        return;
      }
      this.seo.update({
        page: 'province',
        param: this.province.value()!.slug,
        title: $localize`:@@province.title:Tráfico en ${name}:province: ahora: incidencias, obras y puertos de montaña`,
        description: $localize`:@@province.description:El tráfico en ${name}:province: en tiempo real: accidentes, obras y cortes en sus carreteras, cómo están sus puertos de montaña y el tráfico de cada una de sus localidades, con datos oficiales de la Dirección de Tráfico del Gobierno Vasco.`,
      });
    });
  }

  protected roadPath(code: string): string {
    return '/' + pagePath('road', this.lang, roadSlug(code));
  }

  protected townPath(slug: string): string {
    return '/' + pagePath('town', this.lang, slug);
  }

  protected icon(incident: Incident) {
    return INCIDENT_TYPES[incident.properties.type].icon;
  }
}

/** Where a road comes in the list by what is on it here: the place of its worst incident, or last. */
function rank(road: ProvinceRoad, worstFirst: readonly Incident[]): number {
  return road.incidents.length > 0 ? worstFirst.indexOf(road.incidents[0]) : worstFirst.length;
}

/** Motorways, then national roads, then the rest. */
function network(code: string): number {
  const group = roadGroup(code);
  return group === 'motorway' ? 0 : group === 'national' ? 1 : 2;
}
