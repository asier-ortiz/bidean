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
import { roads } from '../../api/fn/roads/roads';
import { town } from '../../api/fn/towns/town';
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
import { roadGroup, roadSlug } from '../../core/road-code';
import { roadEnds } from '../../core/road-finder';
import { Seo } from '../../core/seo';
import { PROVINCE_SLUGS, provinceName } from '../../core/provinces';
import { LiveMap } from '../../map/live-map';
import { CameraGrid } from '../../shared/camera-grid';
import { FollowButton } from '../../shared/follow-button';
import { Icon } from '../../shared/icon';
import { IncidentCard } from '../../shared/incident-card';
import { RoadBadge } from '../../shared/road-badge';
import { ShareButton } from '../../shared/share-button';
import { SkeletonCards } from '../../shared/skeleton-cards';
import { TrafficLink } from '../../shared/traffic-link';

/** Roads listed before "show all": a large town has dozens, most of them lanes between its villages. */
const ROADS_SHOWN = 8;

/** Cameras shown before "show all". */
const CAMERAS_SHOWN = 6;

interface TownRoad {
  code: string;
  ends: string | null;
  /** In force on this road within the town, most important first. */
  incidents: Incident[];
}

/**
 * The traffic in one town right now: the incidents within its limits, the works announced, the roads
 * that run through it and its cameras. What lies in a town is worked out by the API from where each
 * thing is, the feeds seldom saying so.
 */
@Component({
  selector: 'bd-town-page',
  imports: [
    CameraGrid,
    FollowButton,
    Icon,
    IncidentCard,
    LiveMap,
    RoadBadge,
    RouterLink,
    ShareButton,
    SkeletonCards,
    TrafficLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './town-page.html',
  styleUrl: './town-page.scss',
})
export class TownPage {
  /** The town's slug from the URL, bound by the router: its own, or a shorter one it answers to. */
  readonly slug = input.required<string>();

  private readonly api = inject(Api);
  private readonly seo = inject(Seo);
  private readonly router = inject(Router);
  private readonly response = inject(RESPONSE_INIT, { optional: true });
  private readonly now = inject(Now);
  private readonly lang = currentLang();

  protected readonly town = rxResource({
    params: () => this.slug(),
    stream: ({ params }) => this.api.invoke(town, { slug: params }),
  });
  protected readonly incidents = rxResource({
    params: () => this.slug(),
    stream: ({ params }) =>
      this.api.invoke(activeIncidents, { town: params, includeUpcoming: true }),
  });
  private readonly roadList = rxResource({
    params: () => this.slug(),
    stream: ({ params }) => this.api.invoke(roads, { town: params }),
  });
  private readonly cameraList = rxResource({
    params: () => this.slug(),
    stream: ({ params }) => this.api.invoke(cameras, { town: params }),
  });

  protected readonly notFound = computed(() => {
    const error = this.town.error();
    return error instanceof HttpErrorResponse && error.status === 404;
  });

  protected readonly name = computed(() => (this.town.hasValue() ? this.town.value().name : null));
  protected readonly province = computed(() =>
    this.town.hasValue() ? provinceName(this.town.value().province) : null,
  );
  /** The page of the province the town is in. */
  protected readonly provincePath = computed(() =>
    this.town.hasValue()
      ? '/' + pagePath('province', this.lang, PROVINCE_SLUGS[this.town.value().province])
      : null,
  );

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

  /** What the visitor unfolded, which Back brings back: all of it folded on another town. */
  private readonly memory = pageMemory<{ unfolded: boolean; roads: boolean; cameras: boolean }>(
    'bideanTown',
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

  /**
   * The roads through the town: those with something on them here first, the worst first; then
   * motorways and national roads before the provinces' own, each in the catalogue's order.
   */
  protected readonly roads = computed<TownRoad[]>(() => {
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

  private readonly everyCamera = computed(() =>
    this.cameraList.hasValue() ? this.cameraList.value().features : [],
  );
  /** The cameras that still publish: the others are only counted. */
  protected readonly cameraFeatures = computed(() =>
    this.everyCamera().filter((camera) => publishing(camera, this.now.value())),
  );
  protected readonly silentCameras = computed(
    () => this.everyCamera().length - this.cameraFeatures().length,
  );
  protected readonly allCameras = linkedSignal({
    source: this.slug,
    computation: () => this.memory.saved?.cameras ?? false,
  });
  protected readonly camerasShown = computed(() =>
    this.allCameras() ? this.cameraFeatures() : this.cameraFeatures().slice(0, CAMERAS_SHOWN),
  );

  /** What the map shows: what is in force in the town, its cameras and its limit. */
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
  /** Undefined until the town has been read, for the map to frame it only once. */
  protected readonly bounds = computed(() =>
    this.town.hasValue() ? this.town.value().bounds : this.town.isLoading() ? undefined : null,
  );
  protected readonly outline = computed(() =>
    this.town.hasValue() ? this.town.value().outline : null,
  );

  protected readonly shareTitle = computed(
    () => $localize`:@@town.shareTitle:Tráfico en ${this.name() ?? ''}:town:`,
  );
  protected readonly shareText = computed(
    () => $localize`:@@town.shareText:El tráfico en ${this.name() ?? ''}:town: ahora, en Bidean`,
  );

  constructor() {
    this.memory.keep(() => ({
      unfolded: this.unfolded(),
      roads: this.allRoads(),
      cameras: this.allCameras(),
    }));
    reloadOnLiveRevision(() => {
      this.incidents.reload();
      this.roadList.reload();
    });
    reloadCamerasEveryMinute(() => this.cameraList.reload());

    // A town reached under a shorter slug (/localidad/donostia) is shown at its own address.
    effect(() => {
      if (this.town.hasValue() && this.town.value().slug !== this.slug()) {
        void this.router.navigateByUrl('/' + pagePath('town', this.lang, this.town.value().slug), {
          replaceUrl: true,
        });
      }
    });

    effect(() => {
      if (this.notFound()) {
        this.seo.notFound($localize`:@@town.notFound.pageTitle:Localidad desconocida`);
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
        page: 'town',
        param: this.town.value()!.slug,
        title: $localize`:@@town.title:Tráfico en ${name}:town: ahora: incidencias, obras y cámaras`,
        description: $localize`:@@town.description:El tráfico en ${name}:town: en tiempo real: accidentes, obras y cortes en sus carreteras, y sus cámaras de tráfico, con datos oficiales de la Dirección de Tráfico del Gobierno Vasco.`,
      });
    });
  }

  protected roadPath(code: string): string {
    return '/' + pagePath('road', this.lang, roadSlug(code));
  }

  protected icon(incident: Incident) {
    return INCIDENT_TYPES[incident.properties.type].icon;
  }
}

/** Where a road comes in the list by what is on it here: the place of its worst incident, or last. */
function rank(road: TownRoad, worstFirst: readonly Incident[]): number {
  return road.incidents.length > 0 ? worstFirst.indexOf(road.incidents[0]) : worstFirst.length;
}

/** Motorways, then national roads, then the rest. */
function network(code: string): number {
  const group = roadGroup(code);
  return group === 'motorway' ? 0 : group === 'national' ? 1 : 2;
}
