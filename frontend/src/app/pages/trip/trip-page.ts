import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  PLATFORM_ID,
  computed,
  inject,
  linkedSignal,
} from '@angular/core';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { catchError, of } from 'rxjs';
import { Api } from '../../api/api';
import { place } from '../../api/fn/places/place';
import { trip } from '../../api/fn/trips/trip';
import {
  BoundingBox,
  FeatureCollectionCameraProperties,
  FeatureCollectionIncidentProperties,
  Place,
  TripRoute,
} from '../../api/models';
import { AlertSettings } from '../../core/alert-settings';
import { RoadAlerts } from '../../core/alerts';
import { Confirmations } from '../../core/confirmations';
import {
  FollowedRoad,
  FollowedRoads,
  MAX_FOLLOWED,
  followedLegs,
  stretchOf,
  takesIn,
} from '../../core/followed-roads';
import { Formats } from '../../core/format';
import { IncidentStore } from '../../core/incident-store';
import { legStatus } from '../../core/legs';
import { currentLang, pagePath } from '../../core/locale';
import { pageMemory } from '../../core/page-memory';
import { RoadCatalogue } from '../../core/road-catalogue';
import { roadSlug } from '../../core/road-code';
import { RoadCourses } from '../../core/road-courses';
import { roadEnds } from '../../core/road-finder';
import { Seo } from '../../core/seo';
import { drivenLine, followable, routeRoads, undrawnRoads } from '../../core/trips';
import { wayLabel } from '../../core/ways';
import { FollowedLine, LiveMap } from '../../map/live-map';
import { Icon } from '../../shared/icon';
import { PlacePicker } from '../../shared/place-picker';
import { RoadBadge } from '../../shared/road-badge';

/** Around the two places, in degrees (some two kilometres), so that neither is on the map's edge. */
const MARGIN = 0.02;

/** A road of the drive, as the page lists it and as it would be followed. */
interface TripRoad {
  followed: FollowedRoad;
  /** "Vitoria-Gasteiz – Bilbao": the road by its ends; null when they are not known. */
  ends: string | null;
  /** "km 3,7–23,6"; null when the whole road counts. */
  km: string | null;
  /** How many kilometres of it the drive takes: its row is drawn the taller for them. */
  length: number;
  /** "Hacia Bilbao"; null when the way is not known. */
  way: string | null;
  /** Followed already as the drive needs it, before this drive: it stays as it is. */
  already: boolean;
  /**
   * Followed already, but along less of it than the drive needs, or the other way only: following
   * the drive widens it.
   */
  widens: boolean;
}

/** Why a drive could not be worked out. */
type Trouble = 'busy' | 'limit' | 'unavailable';

/**
 * From where to where: the visitor names two places and is shown the roads the drive between them
 * goes along, each with the kilometres driven on it and the way, to follow them all at once. For
 * whoever drives every day between two towns and does not know the codes of the roads in between.
 *
 * <p>The two places are in the address, so that a drive can be kept or sent to somebody. The drive is
 * asked for in the browser alone, never while the server draws the page: what one address may ask of
 * the routing engine is counted by the address, and the server's own is everybody's.
 */
@Component({
  selector: 'bd-trip-page',
  imports: [Icon, LiveMap, PlacePicker, RoadBadge, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './trip-page.html',
  styleUrl: './trip-page.scss',
})
export class TripPage {
  private readonly api = inject(Api);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly lang = currentLang();
  private readonly alerts = inject(RoadAlerts);
  private readonly alertSettings = inject(AlertSettings);
  private readonly confirmations = inject(Confirmations);
  private readonly courses = inject(RoadCourses);
  private readonly catalogue = inject(RoadCatalogue);
  protected readonly formats = new Formats(this.lang);
  protected readonly store = inject(IncidentStore);
  protected readonly followed = inject(FollowedRoads);

  /** The places chosen on this page, by their slugs: those are not asked of the server again. */
  private readonly chosen = new Map<string, Place>();
  private readonly query = toSignal(this.route.queryParamMap, {
    initialValue: this.route.snapshot.queryParamMap,
  });
  private readonly fromSlug = computed(() => this.query().get('from'));
  private readonly toSlug = computed(() => this.query().get('to'));
  protected readonly avoidTolls = computed(() => this.query().get('tolls') === 'avoid');

  private readonly fromPlace = this.placeOf(this.fromSlug);
  private readonly toPlace = this.placeOf(this.toSlug);
  protected readonly from = computed(() => this.fromPlace.value() ?? null);
  protected readonly to = computed(() => this.toPlace.value() ?? null);
  /** The same place twice is no drive. */
  protected readonly samePlace = computed(() => {
    const from = this.from();
    return from !== null && from.slug === this.to()?.slug;
  });

  protected readonly trip = rxResource({
    params: () => {
      const from = this.from();
      const to = this.to();
      return this.browser && from && to && from.slug !== to.slug
        ? { from: from.slug, to: to.slug, avoidTolls: this.avoidTolls() }
        : undefined;
    },
    stream: ({ params }) => this.api.invoke(trip, params),
  });

  /** What went wrong with the drive asked for, when something did. */
  protected readonly trouble = computed<Trouble | null>(() => {
    const error = this.trip.error();
    if (!error) {
      return null;
    }
    const status = error instanceof HttpErrorResponse ? error.status : 0;
    return status === 429 ? 'limit' : status === 503 ? 'busy' : 'unavailable';
  });

  protected readonly routes = computed<TripRoute[]>(() =>
    this.trip.hasValue() ? this.trip.value().routes : [],
  );
  /** The way of making the drive that was being read, which Back brings back. */
  private readonly memory = pageMemory<{ shown: number }>('bideanTrip');
  /** Which way of making the drive is shown: the first, until the other is asked for. */
  protected readonly shown = linkedSignal<TripRoute[], number>({
    source: this.routes,
    computation: () => this.memory.saved?.shown ?? 0,
  });
  protected readonly shownRoute = computed<TripRoute | null>(
    () => this.routes()[this.shown()] ?? null,
  );

  /** The roads of the drive left out of what is to be followed: none, until one is. */
  protected readonly leftOut = linkedSignal<TripRoute | null, ReadonlySet<string>>({
    source: this.shownRoute,
    computation: () => new Set<string>(),
  });

  protected readonly roads = computed<TripRoad[]>(() => {
    const route = this.shownRoute();
    if (!route) {
      return [];
    }
    const byCode = new Map(this.catalogue.list().map((road) => [road.code, road]));
    const mine = new Map(this.followed.list().map((road) => [road.road, road]));
    return followable(route.stretches).map((followed) => {
      const towns = byCode.get(followed.road)?.towns ?? [];
      const stretch = stretchOf(followed);
      const before = mine.get(followed.road);
      const already = before !== undefined && takesIn(before, followed);
      return {
        followed,
        ends: roadEnds({ towns }),
        km: stretch ? this.formats.kmRange(stretch.from, stretch.to) : null,
        length: stretch ? Math.abs(stretch.to - stretch.from) : 0,
        way: followed.way ? wayLabel(followed.way, towns) : null,
        already,
        widens: before !== undefined && !already,
      };
    });
  });

  /**
   * What following the drive would add: its roads not followed yet, or followed along less than it
   * needs, and not left out.
   */
  protected readonly toFollow = computed(() =>
    this.roads()
      .filter((road) => !road.already && !this.leftOut().has(road.followed.road))
      .map((road) => road.followed),
  );
  /** Whether the drive can be followed: the roads followed are read, and it would add to them. */
  protected readonly canFollow = computed(
    () => this.followed.loaded() && this.toFollow().length > 0,
  );

  /** The roads of the drive that come with no line of what is driven: those are drawn whole. */
  private readonly whole = rxResource({
    params: () => {
      const route = this.shownRoute();
      const undrawn = route ? undrawnRoads(route) : [];
      return this.browser && undrawn.length > 0 ? undrawn : undefined;
    },
    stream: ({ params }) => this.courses.of(params.map((road) => ({ road }))),
  });
  /** Each road of the drive along what is driven of it, as the map draws the roads one follows. */
  protected readonly mapLines = computed<FollowedLine[]>(() => {
    const route = this.shownRoute();
    if (!route) {
      return [];
    }
    const ends = new Map(this.roads().map((road) => [road.followed.road, road.ends]));
    const whole = new Map(
      (this.whole.hasValue() ? this.whole.value() : []).map(({ road, course }) => [road, course]),
    );
    return routeRoads(route).flatMap((road) => {
      const course = drivenLine(route, road) ?? whole.get(road) ?? null;
      return course ? [{ road, course, ends: ends.get(road) ?? null }] : [];
    });
  });
  /** What the drive goes along that is none of its roads, for the map to draw it whole. */
  protected readonly rest = computed(() => this.shownRoute()?.otherLine ?? null);
  /**
   * Which of the other kilometres are along roads with a code that Bidean has no page for: nothing
   * was ever published about them, so there is nothing to follow there. Null when there is none.
   */
  protected readonly otherRoads = computed<string | null>(() => {
    const roads = this.shownRoute()?.otherRoads ?? [];
    if (roads.length === 0) {
      return null;
    }
    if (roads.length === 1) {
      const km = this.formats.number(roads[0].km);
      return $localize`:@@trip.otherRoad:De ellos, ${km}:km: km por la ${roads[0].road}:road:, de la que Bidean no tiene datos.`;
    }
    const list = roads.map(({ road, km }) => `${road} (${this.formats.number(km)} km)`).join(', ');
    return $localize`:@@trip.otherRoads:De ellos, por carreteras de las que Bidean no tiene datos: ${list}:roads:.`;
  });
  /** What is in force on the roads of the drive, where it is driven and in its way. */
  protected readonly mapIncidents = computed<FeatureCollectionIncidentProperties | null>(() => {
    if (!this.store.loaded()) {
      return null;
    }
    const legs = followedLegs(this.roads().map((road) => road.followed));
    return {
      type: 'FeatureCollection',
      features: legStatus(legs, this.store.inForce(), []).inForce,
    };
  });
  /**
   * Around the two places and everything drawn of the drive, with some room. Not known until all
   * of it is in: the map frames a drive once, and would otherwise frame half of it.
   */
  protected readonly bounds = computed<BoundingBox | undefined>(() => {
    const from = this.from();
    const to = this.to();
    if (!from || !to || !this.shownRoute() || this.whole.isLoading()) {
      return undefined;
    }
    const drawn = [
      ...this.mapLines().flatMap((line) => line.course.coordinates.flat()),
      ...(this.rest()?.coordinates.flat() ?? []),
    ];
    const lons = [from.longitude, to.longitude, ...drawn.map((position) => position[0])];
    const lats = [from.latitude, to.latitude, ...drawn.map((position) => position[1])];
    return {
      minLon: Math.min(...lons) - MARGIN,
      minLat: Math.min(...lats) - MARGIN,
      maxLon: Math.max(...lons) + MARGIN,
      maxLat: Math.max(...lats) + MARGIN,
    };
  });
  /** One frame for each way of making each drive: choosing the other way frames that one. */
  protected readonly fitKey = computed(
    () => `${this.fromSlug()}|${this.toSlug()}|${this.avoidTolls()}|${this.shown()}`,
  );
  /** The map frames what it shows once it has all of it, cameras among it: here there are none. */
  protected readonly noCameras: FeatureCollectionCameraProperties = {
    type: 'FeatureCollection',
    features: [],
  };

  protected readonly homePath = '/';
  protected readonly aboutPath = '/' + pagePath('about', this.lang);

  constructor() {
    this.memory.keep(() => ({ shown: this.shown() }));
    inject(Seo).update({
      page: 'trip',
      title: $localize`:@@trip.title:Tu trayecto`,
      description: $localize`:@@trip.description:Di de dónde a dónde vas y Bidean te dice por qué carreteras de Euskadi pasas, para seguirlas y recibir una notificación cuando pase algo en tu tramo.`,
    });
  }

  protected pickFrom(place: Place | null): void {
    this.pick('from', place);
  }

  protected pickTo(place: Place | null): void {
    this.pick('to', place);
  }

  protected setAvoidTolls(avoid: boolean): void {
    void this.router.navigate([], {
      queryParams: { tolls: avoid ? 'avoid' : null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  protected show(index: number): void {
    this.shown.set(index);
  }

  /** Leaves a road of the drive out of what is to be followed, or takes it back in. */
  protected include(road: string, included: boolean): void {
    const left = new Set(this.leftOut());
    if (included) {
      left.delete(road);
    } else {
      left.add(road);
    }
    this.leftOut.set(left);
  }

  /** Follows the roads of the drive not left out, each along its stretch, and says so. */
  protected async follow(): Promise<void> {
    const wanted = this.toFollow();
    const added = await this.alerts.followTrip(wanted);
    if (added.length < wanted.length) {
      this.confirmations.say({
        icon: 'info',
        text: $localize`:@@trip.full:Ya sigues ${MAX_FOLLOWED}:max: carreteras, el máximo. Deja de seguir alguna para seguir las de este trayecto.`,
      });
      return;
    }
    this.confirmations.say({
      icon: 'star-filled',
      text:
        added.length === 1
          ? $localize`:@@trip.saidOne:Sigues 1 carretera de tu trayecto`
          : $localize`:@@trip.saidMany:Sigues ${added.length}:count: carreteras de tu trayecto`,
      action: this.followed.alert()
        ? { label: $localize`:@@follow.seeMine:Ver tus carreteras`, path: this.homePath }
        : {
            label: $localize`:@@alerts.enable:Activar notificaciones`,
            run: () => this.alertSettings.show(),
          },
    });
  }

  protected roadPath(code: string): string {
    return '/' + pagePath('road', this.lang, roadSlug(code));
  }

  /** "N-622, AP-68, A-624": the roads of a way of making the drive, to tell it from the other. */
  protected roadsOf(route: TripRoute): string {
    return routeRoads(route).join(', ');
  }

  private pick(end: 'from' | 'to', place: Place | null): void {
    if (place) {
      this.chosen.set(place.slug, place);
    }
    void this.router.navigate([], {
      queryParams: { [end]: place?.slug ?? null },
      queryParamsHandling: 'merge',
      replaceUrl: true,
    });
  }

  /** The place a slug of the address means: the one chosen here, or else asked of the server. */
  private placeOf(slug: () => string | null) {
    return rxResource({
      params: () => (this.browser ? (slug() ?? undefined) : undefined),
      stream: ({ params }) => {
        const chosen = this.chosen.get(params);
        return chosen
          ? of(chosen)
          : this.api.invoke(place, { slug: params }).pipe(catchError(() => of(null)));
      },
    });
  }
}
