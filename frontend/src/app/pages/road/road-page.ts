import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  RESPONSE_INIT,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  viewChild,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Api } from '../../api/api';
import { cameras } from '../../api/fn/cameras/cameras';
import { activeIncidents } from '../../api/fn/incidents/active-incidents';
import { road } from '../../api/fn/roads/road';
import { INCIDENT_TYPES, Incident, byImportance } from '../../core/incidents';
import { reloadOnLiveRevision } from '../../core/live';
import { currentLang, pagePath } from '../../core/locale';
import { Seo } from '../../core/seo';
import { parseRoadCode, roadSlug } from '../../core/road-code';
import { roadEnds } from '../../core/road-finder';
import { encodeLeg } from '../../core/trips';
import { WAYS, Way, concernsWay, wayLabel } from '../../core/ways';
import { IncidentCard } from '../../shared/incident-card';
import { FollowButton } from '../../shared/follow-button';
import { Icon } from '../../shared/icon';
import { RoadBadge } from '../../shared/road-badge';
import { LiveMap } from '../../map/live-map';
import { CameraGrid } from '../../shared/camera-grid';
import { RoadHistory } from './road-history';
import { RoadStrip } from './road-strip';

/** Everything about one road right now: incidents along it, works coming up and its cameras. */
@Component({
  selector: 'bd-road-page',
  imports: [
    CameraGrid,
    FollowButton,
    Icon,
    IncidentCard,
    LiveMap,
    RoadBadge,
    RoadHistory,
    RoadStrip,
    RouterLink,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './road-page.html',
  styleUrl: './road-page.scss',
})
export class RoadPage {
  /** The road's slug from the URL, bound by the router; the route guard has made it canonical. */
  readonly code = input.required<string>();

  private readonly api = inject(Api);
  private readonly seo = inject(Seo);
  private readonly document = inject(DOCUMENT);
  private readonly response = inject(RESPONSE_INIT, { optional: true });
  private readonly grid = viewChild(CameraGrid);

  /** Null when the URL holds something that is not a road code at all. */
  private readonly parsed = computed(() => parseRoadCode(this.code()));
  protected readonly roadCode = computed(() => this.parsed() ?? this.code().toUpperCase());

  protected readonly road = rxResource({
    params: () => this.parsed() ?? undefined,
    stream: ({ params }) => this.api.invoke(road, { code: params }),
  });
  protected readonly incidents = rxResource({
    params: () => this.parsed() ?? undefined,
    stream: ({ params }) =>
      this.api.invoke(activeIncidents, { road: params, includeUpcoming: true }),
  });
  private readonly cameraList = rxResource({
    params: () => this.parsed() ?? undefined,
    stream: ({ params }) => this.api.invoke(cameras, { road: params }),
  });

  protected readonly notFound = computed(() => {
    const error = this.road.error();
    return this.parsed() === null || (error instanceof HttpErrorResponse && error.status === 404);
  });

  protected readonly incidentCollection = computed(() =>
    this.incidents.hasValue() ? this.incidents.value() : null,
  );

  protected readonly ways = WAYS;
  /** The way the visitor goes along the road, to leave out what only concerns the other; null for both. */
  protected readonly way = linkedSignal<string, Way | null>({
    source: this.roadCode,
    computation: () => null,
  });
  /** Offered when some incident concerns one way alone: otherwise there would be nothing to leave out. */
  protected readonly showWays = computed(
    () =>
      this.way() !== null ||
      (this.incidentCollection()?.features ?? []).some(
        (incident) =>
          incident.properties.travelDirection === 'INCREASING' ||
          incident.properties.travelDirection === 'DECREASING',
      ),
  );
  private readonly inWay = computed(() =>
    (this.incidentCollection()?.features ?? []).filter((incident) =>
      concernsWay(incident, this.way()),
    ),
  );

  protected readonly inForce = computed(() =>
    this.inWay()
      .filter((incident) => !incident.properties.upcoming)
      .sort(byImportance),
  );
  protected readonly upcoming = computed(() =>
    this.inWay()
      .filter((incident) => incident.properties.upcoming)
      .sort((a, b) => a.properties.validFrom.localeCompare(b.properties.validFrom)),
  );
  /** In force only: upcoming works would clutter the map of what is happening now. */
  protected readonly mapIncidents = computed(() =>
    this.incidentCollection()
      ? { type: 'FeatureCollection' as const, features: this.inForce() }
      : null,
  );
  protected readonly cameraCollection = computed(() =>
    this.cameraList.hasValue() ? this.cameraList.value() : null,
  );
  protected readonly cameraFeatures = computed(() => this.cameraCollection()?.features ?? []);
  /** Undefined until the road has been read, for the map to frame it only once. */
  protected readonly roadBounds = computed(() =>
    this.road.hasValue() ? this.road.value().bounds : this.road.isLoading() ? undefined : null,
  );

  protected readonly upcomingNote = computed(() => {
    const count = this.upcoming().length;
    return count === 1
      ? $localize`:@@road.upcoming.one:1 programada`
      : $localize`:@@road.upcoming.many:${count}:count: programadas`;
  });

  /** The most serious incident in force sets the colour of the status line. */
  protected readonly worst = computed<Incident | undefined>(() => this.inForce()[0]);
  protected readonly worstType = computed(() => {
    const worst = this.worst();
    return worst ? INCIDENT_TYPES[worst.properties.type] : null;
  });

  /** The municipalities along the road, from one end to the other. */
  protected readonly towns = computed(() => (this.road.hasValue() ? this.road.value().towns : []));

  /** Starts a trip with this road, on the trips page; one way when the visitor chose one. */
  protected readonly tripsPath = '/' + pagePath('trips', currentLang());
  protected readonly newLeg = computed(() =>
    encodeLeg({
      road: this.roadCode(),
      from: null,
      to: null,
      ...(this.way() ? { direction: this.way()! } : {}),
    }),
  );
  protected readonly roadsPath = '/' + pagePath('roads', currentLang());

  constructor() {
    reloadOnLiveRevision(() => {
      this.road.reload();
      this.incidents.reload();
    });

    effect(() => {
      const code = this.roadCode();
      if (this.notFound()) {
        this.seo.notFound($localize`:@@road.notFound.pageTitle:${code}:road: sin datos`);
        if (this.response) {
          this.response.status = 404;
        }
        return;
      }
      const ends = roadEnds({ towns: this.towns() });
      this.seo.update({
        page: 'road',
        param: roadSlug(code),
        title: $localize`:@@road.title:${code}:road: ahora: incidencias, obras y cámaras`,
        description: ends
          ? $localize`:@@road.descriptionEnds:Estado de la ${code}:road: (${ends}:ends:) en tiempo real: accidentes, obras, cortes y cámaras de tráfico, con datos oficiales de la Dirección de Tráfico del Gobierno Vasco.`
          : $localize`:@@road.description:Estado de la ${code}:road: en tiempo real: accidentes, obras, cortes y cámaras de tráfico, con datos oficiales de la Dirección de Tráfico del Gobierno Vasco.`,
      });
    });
  }

  /** "Hacia Irun", after the town at that end of the road. */
  protected wayName(way: Way): string {
    return wayLabel(way, this.towns());
  }

  /** Scrolls to the incidents behind a strip marker and outlines them for a moment. */
  protected highlight(ids: string[]): void {
    const cards = ids
      .map((id) => this.document.getElementById(`incident-${id}`))
      .filter((card) => card !== null);
    cards[0]?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    for (const card of cards) {
      card.classList.add('highlight');
      setTimeout(() => card.classList.remove('highlight'), 2500);
    }
  }

  protected openCamera(id: string): void {
    this.grid()?.reveal(id);
  }
}
