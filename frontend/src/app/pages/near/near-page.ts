import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Api } from '../../api/api';
import { cameras } from '../../api/fn/cameras/cameras';
import { kilometrePoints } from '../../api/fn/roads/kilometre-points';
import { roads } from '../../api/fn/roads/roads';
import {
  FeatureCollectionCameraProperties,
  FeatureCollectionIncidentProperties,
  Road,
} from '../../api/models';
import { publishing, reloadCamerasEveryMinute } from '../../core/camera-snapshots';
import { CurrentPosition } from '../../core/current-position';
import { Formats } from '../../core/format';
import { boundsAround } from '../../core/geo';
import { INCIDENT_TYPES, Incident, byImportanceAt } from '../../core/incidents';
import { IncidentStore } from '../../core/incident-store';
import { currentLang, pagePath } from '../../core/locale';
import { NearIncident, nearbyCameras, nearbyIncidents, nearbyRoads } from '../../core/nearby';
import { pageMemory } from '../../core/page-memory';
import { roadEnds } from '../../core/road-finder';
import { Now } from '../../core/now';
import { roadSlug } from '../../core/road-code';
import { Seo } from '../../core/seo';
import { LiveMap } from '../../map/live-map';
import { CameraGrid } from '../../shared/camera-grid';
import { FollowButton } from '../../shared/follow-button';
import { Icon } from '../../shared/icon';
import { IncidentCard } from '../../shared/incident-card';
import { RoadBadge } from '../../shared/road-badge';
import { SkeletonCards } from '../../shared/skeleton-cards';
import { SearchInstead } from './search-instead';

/** How far around the visitor the page looks, in kilometres. */
export const RADII = [5, 10, 25] as const;
export type Radius = (typeof RADII)[number];

/** Further than this from every known road, the visitor is not in the Basque Country. */
const OUT_OF_AREA_METRES = 30_000;

/** Roads listed before "show all". */
const ROADS_SHOWN = 6;

/** Cameras shown, nearest first. */
const CAMERAS_SHOWN = 4;

interface NearRoadEntry {
  road: string;
  ends: string | null;
  km: string;
  distance: string;
  /** In force near the visitor on this road, most important first. */
  incidents: Incident[];
}

/**
 * What is near the visitor: incidents, roads and cameras within a radius they choose. Their position
 * comes from the browser and stays there: the page fetches the same data for everyone (every road's
 * kilometre points, the cameras, the incidents) and works out what is near on the device.
 */
@Component({
  selector: 'bd-near-page',
  imports: [
    CameraGrid,
    FollowButton,
    Icon,
    IncidentCard,
    LiveMap,
    RoadBadge,
    RouterLink,
    SearchInstead,
    SkeletonCards,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './near-page.html',
  styleUrl: './near-page.scss',
})
export class NearPage {
  private readonly api = inject(Api);
  private readonly now = inject(Now);
  private readonly lang = currentLang();
  protected readonly formats = new Formats(this.lang);
  protected readonly here = inject(CurrentPosition);
  protected readonly store = inject(IncidentStore);
  protected readonly radii = RADII;
  protected readonly roadsPath = '/' + pagePath('roads', this.lang);
  protected readonly aboutPath = '/' + pagePath('about', this.lang);

  /** How far the visitor looks and what they unfolded, which Back brings back. */
  private readonly memory = pageMemory<{ radius: Radius; roads: boolean }>('bideanNear');
  protected readonly radius = signal<Radius>(this.memory.saved?.radius ?? 10);
  protected readonly allRoads = signal(this.memory.saved?.roads ?? false);

  /** Nothing is fetched until there is a position to compare it with. */
  private readonly located = computed(() => this.here.position() !== null);
  private readonly kilometreList = rxResource({
    params: () => (this.located() ? true : undefined),
    stream: () => this.api.invoke(kilometrePoints),
  });
  private readonly cameraList = rxResource({
    params: () => (this.located() ? true : undefined),
    stream: () => this.api.invoke(cameras),
  });
  private readonly roadList = rxResource({
    params: () => (this.located() ? true : undefined),
    stream: () => this.api.invoke(roads),
  });

  protected readonly loadError = computed(
    () =>
      this.kilometreList.error() !== undefined ||
      this.cameraList.error() !== undefined ||
      this.store.error() !== undefined,
  );

  /** Every road by distance, once the position and the data are in. */
  private readonly byDistance = computed(() => {
    const position = this.here.position();
    if (!position || !this.kilometreList.hasValue() || !this.cameraList.hasValue()) {
      return null;
    }
    return nearbyRoads(position.at, this.kilometreList.value(), this.cameraList.value().features);
  });

  protected readonly ready = computed(() => this.byDistance() !== null && this.store.loaded());

  protected readonly outOfArea = computed(() => {
    const roads = this.byDistance();
    return roads !== null && (roads.length === 0 || roads[0].distance > OUT_OF_AREA_METRES);
  });

  private readonly metres = computed(() => this.radius() * 1000);

  private readonly roadsWithin = computed(() =>
    (this.byDistance() ?? []).filter((road) => road.distance <= this.metres()),
  );

  protected readonly incidents = computed<NearIncident[]>(() => {
    const position = this.here.position();
    if (!position || !this.ready()) {
      return [];
    }
    return nearbyIncidents(position.at, this.store.inForce(), this.roadsWithin(), this.metres());
  });

  protected readonly roads = computed<NearRoadEntry[]>(() => {
    const catalogue = new Map<string, Road>(
      this.roadList.hasValue() ? this.roadList.value().map((road) => [road.code, road]) : [],
    );
    return this.roadsWithin().map((near) => {
      const known = catalogue.get(near.road);
      return {
        road: near.road,
        ends: known ? roadEnds(known) : null,
        km: this.formats.kmRange(Math.round(near.km), null)!,
        distance: this.formats.distance(near.distance),
        incidents: this.incidents()
          .map((entry) => entry.incident)
          .filter((incident) => incident.properties.road === near.road)
          .sort(byImportanceAt(this.now.value())),
      };
    });
  });

  protected readonly roadsShown = computed(() =>
    this.allRoads() ? this.roads() : this.roads().slice(0, ROADS_SHOWN),
  );

  private readonly everyCameraWithin = computed(() => {
    const position = this.here.position();
    if (!position || !this.cameraList.hasValue()) {
      return [];
    }
    return nearbyCameras(position.at, this.cameraList.value().features, this.metres());
  });
  /** The cameras within the radius that still publish: the others are only counted. */
  private readonly camerasWithin = computed(() =>
    this.everyCameraWithin().filter((near) => publishing(near.camera, this.now.value())),
  );
  protected readonly silentCameras = computed(
    () => this.everyCameraWithin().length - this.camerasWithin().length,
  );

  protected readonly camerasShown = computed(() =>
    this.camerasWithin()
      .slice(0, CAMERAS_SHOWN)
      .map((near) => near.camera),
  );

  /** What the map shows: only what is within the radius, framed around it. */
  protected readonly mapIncidents = computed<FeatureCollectionIncidentProperties | null>(() =>
    this.ready()
      ? {
          type: 'FeatureCollection',
          features: this.incidents()
            .map((entry) => entry.incident)
            .filter((incident) => incident.geometry !== null),
        }
      : null,
  );
  protected readonly mapCameras = computed<FeatureCollectionCameraProperties | null>(() =>
    this.ready()
      ? { type: 'FeatureCollection', features: this.camerasWithin().map((near) => near.camera) }
      : null,
  );
  protected readonly mapHere = computed(() => {
    const position = this.here.position();
    return position ? { at: position.at, radius: this.metres() } : null;
  });
  protected readonly mapBounds = computed(() => {
    const position = this.here.position();
    return position ? boundsAround(position.at, this.metres()) : null;
  });
  /** A new position or radius frames the map again. */
  protected readonly mapKey = computed(() => {
    const position = this.here.position();
    return position ? `${position.takenAt}:${this.radius()}` : null;
  });

  /**
   * Asked where they are and left with nothing: the position did not come and there is none from
   * before. The page then offers the search, in place of a message and a blank.
   */
  protected readonly stranded = computed(() => {
    const state = this.here.state();
    return (
      this.here.position() === null &&
      (state === 'denied' || state === 'unavailable' || state === 'unsupported')
    );
  });

  constructor() {
    this.memory.keep(() => ({ radius: this.radius(), roads: this.allRoads() }));
    reloadCamerasEveryMinute(() => this.cameraList.reload());
    inject(Seo).update({
      page: 'near',
      title: $localize`:@@near.title:Cerca de ti`,
      description: $localize`:@@near.description:Las incidencias, carreteras y cámaras de Euskadi más cercanas a ti. Bidean no recibe tu ubicación.`,
    });

    // Only in the browser, and without asking: a visitor who allowed it before sees what is near at
    // once; anyone else gets the button.
    afterNextRender(() => {
      void this.here.locateIfAllowed();
    });
  }

  protected setRadius(radius: Radius): void {
    this.radius.set(radius);
  }

  protected distanceLabel(entry: NearIncident): string {
    const distance = this.formats.distance(entry.distance);
    return entry.alongRoad
      ? $localize`:@@near.distanceAlong:a unos ${distance}:distance: por la carretera`
      : $localize`:@@near.distance:a ${distance}:distance:`;
  }

  protected roadPath(code: string): string {
    return '/' + pagePath('road', this.lang, roadSlug(code));
  }

  protected icon(incident: Incident) {
    return INCIDENT_TYPES[incident.properties.type].icon;
  }

  protected takenAt(): string {
    const position = this.here.position();
    return position ? this.formats.clock(new Date(position.takenAt).toISOString()) : '';
  }
}
