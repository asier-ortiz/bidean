import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  ElementRef,
  RESPONSE_INIT,
  afterRenderEffect,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  untracked,
  viewChild,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { rxResource, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Api } from '../../api/api';
import { cameras } from '../../api/fn/cameras/cameras';
import { passes } from '../../api/fn/mountain-passes/passes';
import { activeIncidents } from '../../api/fn/incidents/active-incidents';
import { incident as incidentById } from '../../api/fn/incidents/incident';
import { road } from '../../api/fn/roads/road';
import { publishing, reloadCamerasEveryMinute } from '../../core/camera-snapshots';
import {
  INCIDENT_TYPES,
  Incident,
  byImportanceAt,
  impactLevel,
  incidentDetail,
  isNews,
  mergeBothWays,
  shownFolded,
  trafficImpact,
} from '../../core/incidents';
import { FollowedRoads } from '../../core/followed-roads';
import { reloadOnLiveRevision } from '../../core/live';
import { Formats } from '../../core/format';
import { currentLang, pagePath } from '../../core/locale';
import { Seo } from '../../core/seo';
import { parseRoadCode, roadSlug } from '../../core/road-code';
import { roadEnds } from '../../core/road-finder';
import { nearestCamera } from '../../core/nearby';
import { Now } from '../../core/now';
import { cameBack, pageMemory } from '../../core/page-memory';
import { restricted } from '../../core/passes';
import { WAYS, Way, concernsWay, wayLabel, waySummary } from '../../core/ways';
import { IncidentCard } from '../../shared/incident-card';
import { AlertButton } from '../../shared/alert-button';
import { FollowButton } from '../../shared/follow-button';
import { Icon } from '../../shared/icon';
import { RoadBadge } from '../../shared/road-badge';
import { LiveMap } from '../../map/live-map';
import { CameraGrid } from '../../shared/camera-grid';
import { PassList } from '../../shared/pass-list';
import { ShareButton } from '../../shared/share-button';
import { SkeletonCards } from '../../shared/skeleton-cards';
import { TrafficLink } from '../../shared/traffic-link';
import { TypeCount } from '../../shared/type-count';
import { RoadHistory } from './road-history';
import { RoadStrip } from './road-strip';
import { RoadTowns } from './road-towns';
import { slimWhileStuck } from './stuck-strip';

/** Everything about one road right now: incidents along it, works coming up and its cameras. */
@Component({
  selector: 'bd-road-page',
  imports: [
    AlertButton,
    CameraGrid,
    FollowButton,
    Icon,
    IncidentCard,
    LiveMap,
    PassList,
    RoadBadge,
    RoadHistory,
    RoadStrip,
    RoadTowns,
    RouterLink,
    ShareButton,
    SkeletonCards,
    TrafficLink,
    TypeCount,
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
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly now = inject(Now);
  protected readonly followed = inject(FollowedRoads);
  private readonly lang = currentLang();
  private readonly grid = viewChild(CameraGrid);
  private readonly stripMark = viewChild<ElementRef<HTMLElement>>('stripMark');
  private readonly stripSlot = viewChild<ElementRef<HTMLElement>>('stripSlot');
  private readonly mapArea = viewChild<ElementRef<HTMLElement>>('mapArea');
  private readonly history = viewChild<unknown>('history');

  /** What the visitor changed on the page, which Back brings back: as it starts on another road. */
  private readonly memory = pageMemory<{ way: Way | null; works: boolean; history: boolean }>(
    'bideanRoad',
  );
  /**
   * The history is loaded when scrolled to. Whoever had it on the page as they left has it again at
   * once on the way back: without it the page is shorter, and where it was left is somewhere else.
   */
  protected readonly historyWanted = this.memory.saved?.history ?? false;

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
  /**
   * Still to come for the first time, the road or what is on it: shapes keep their room meanwhile.
   * Read again after a live update, each stays on the page as it was until the new copy is in.
   */
  protected readonly roadPending = computed(() => !this.road.hasValue() && !this.road.error());
  protected readonly incidentsPending = computed(
    () => !this.incidents.hasValue() && !this.incidents.error(),
  );

  protected readonly ways = WAYS;
  /** The way the visitor goes along the road, to leave out what only concerns the other; null for both. */
  protected readonly way = linkedSignal<string, Way | null>({
    source: this.roadCode,
    computation: () => this.memory.saved?.way ?? null,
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
  /** One incident published once per carriageway is one card, in both ways. */
  private readonly merged = computed(() =>
    mergeBothWays(this.incidentCollection()?.features ?? []),
  );
  private readonly inWay = computed(() =>
    this.merged().incidents.filter((incident) => concernsWay(incident, this.way())),
  );

  protected readonly inForce = computed(() =>
    this.inWay()
      .filter((incident) => !incident.properties.upcoming)
      .sort(byImportanceAt(this.now.value())),
  );
  protected readonly upcoming = computed(() =>
    this.inWay()
      .filter((incident) => incident.properties.upcoming)
      .sort((a, b) => a.properties.validFrom.localeCompare(b.properties.validFrom)),
  );
  /**
   * What each way has ahead, said next to the choice of way while none is chosen: which of the two is
   * in trouble, before picking one.
   */
  protected readonly waySummaries = computed(() =>
    this.showWays() && this.way() === null
      ? WAYS.map((way) => {
          const summary = waySummary(this.inForce(), way);
          return {
            ...summary,
            impact: summary.worst ? trafficImpact(summary.worst) : null,
            level: summary.worst ? impactLevel(summary.worst.properties.trafficImpact) : null,
          };
        })
      : null,
  );

  /**
   * A long road has twenty works in force. Past the first six cards, those that let traffic through
   * wait folded: what is news (an accident, a closed road…) always shows.
   */
  private readonly kept = computed(() => shownFolded(this.inForce(), isNews));
  protected readonly foldedWorks = computed(() => this.inForce().length - this.kept());
  /** Unfolded by the reader, or to show the works in focus; folded again on another road. */
  protected readonly worksUnfolded = linkedSignal({
    source: this.roadCode,
    computation: () => this.memory.saved?.works ?? false,
  });
  protected readonly inForceShown = computed(() =>
    this.worksUnfolded() ? this.inForce() : this.inForce().slice(0, this.kept()),
  );
  /**
   * What the strip and the map show: what is in force, and of what is announced only the incident
   * the page was opened at, to answer where it will be. Every upcoming works would clutter the map
   * of what is happening now.
   */
  protected readonly placed = computed(() => {
    const focused = this.focused();
    return focused?.properties.upcoming ? [...this.inForce(), focused] : this.inForce();
  });
  protected readonly mapIncidents = computed(() =>
    this.incidentCollection()
      ? { type: 'FeatureCollection' as const, features: this.placed() }
      : null,
  );
  /**
   * The incident the page was opened at, when nothing says where it is: the feed gave no
   * coordinates and its kilometre could not be placed on the road. Said under the map, which
   * otherwise shows nothing of what the reader came for.
   */
  protected readonly focusedUnplaced = computed(() => {
    const focused = this.focused();
    return !!focused && focused.geometry === null;
  });
  private readonly passList = rxResource({
    params: () => this.parsed() ?? undefined,
    stream: ({ params }) => this.api.invoke(passes, { road: params }),
  });
  protected readonly passesPath = '/' + pagePath('passes', this.lang);
  /** The road's mountain passes, as the latest bulletin says: none out of season. */
  protected readonly roadPasses = computed(() =>
    this.passList.hasValue() ? this.passList.value() : [],
  );
  protected readonly restrictedPasses = computed(() => this.roadPasses().filter(restricted));

  private readonly allCameras = computed(() =>
    this.cameraList.hasValue() ? this.cameraList.value().features : [],
  );
  /** The cameras that still publish: the strip, the map, the cards and the grid show only these. */
  protected readonly cameraFeatures = computed(() =>
    this.allCameras().filter((camera) => publishing(camera, this.now.value())),
  );
  protected readonly silentCameras = computed(
    () => this.allCameras().length - this.cameraFeatures().length,
  );
  protected readonly cameraCollection = computed(() =>
    this.cameraList.hasValue()
      ? { type: 'FeatureCollection' as const, features: this.cameraFeatures() }
      : null,
  );
  /**
   * The incident the URL points at (`#incident-…`), shown in place: its card stands out with the
   * nearest camera, its marker on the strip too, and the map goes to it. None if it has cleared.
   */
  private readonly fragment = toSignal(this.route.fragment, { initialValue: null });
  protected readonly focused = computed(() => {
    const fragment = this.fragment();
    if (!fragment?.startsWith('incident-')) {
      return null;
    }
    // A link may name either record of an incident published once per carriageway.
    const named = fragment.slice('incident-'.length);
    const id = this.merged().shownAs.get(named) ?? named;
    return [...this.inForce(), ...this.upcoming()].find((incident) => incident.id === id) ?? null;
  });
  protected readonly focusedId = computed(() => this.focused()?.id ?? null);

  /**
   * An incident the URL points at that is not on the page, once the page knows what is: a link read
   * an hour after it was shared, most likely, when the incident is over.
   */
  private readonly missingId = computed(() => {
    const fragment = this.fragment();
    return fragment?.startsWith('incident-') && this.incidentCollection() && !this.focused()
      ? fragment.slice('incident-'.length)
      : undefined;
  });
  private readonly missing = rxResource({
    params: () => this.missingId(),
    stream: ({ params }) => this.api.invoke(incidentById, { id: params }),
  });
  /** What the link pointed at and when it ended, to say so rather than open the page unexplained. */
  protected readonly cleared = computed(() => {
    const properties = this.missing.hasValue() ? this.missing.value().properties : null;
    if (properties?.status !== 'CLEARED' || !properties.clearedAt) {
      return null;
    }
    const what = incidentDetail(properties.detail) ?? INCIDENT_TYPES[properties.type].one;
    const km = this.formats.place(properties);
    return {
      what: km ? `${what}, ${km}` : what,
      ago: this.formats.relativeTime(properties.clearedAt, this.now.value()),
    };
  });
  protected readonly focusedCamera = computed(() => {
    const focused = this.focused();
    return focused ? nearestCamera(focused, this.cameraFeatures()) : null;
  });
  /** The incident last brought into view, so that a live update does not scroll the page again. */
  private shownFocus: string | null = null;
  /** The incident the works were last unfolded for: folding them again is then the reader's choice. */
  private unfoldedFor: string | null = null;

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
  /** Each kind of incident's mark, for the signs of the two ways. */
  protected readonly types = INCIDENT_TYPES;
  protected readonly worstType = computed(() => {
    const worst = this.worst();
    return worst ? INCIDENT_TYPES[worst.properties.type] : null;
  });

  private readonly formats = new Formats(currentLang());

  /** The municipalities along the road, from one end to the other. */
  protected readonly towns = computed(() => (this.road.hasValue() ? this.road.value().towns : []));
  /** The page of each town that has one, by its name. */
  protected readonly townSlugs = computed(() =>
    this.road.hasValue() ? this.road.value().townSlugs : {},
  );
  /**
   * What else the road is called: the name it had (the BI-30 was the N-637), the official name of a
   * stretch of it (the A-8 through Bilbao is the BI-10), with the kilometres it runs between, or
   * another the whole of it goes by (the A-636 is the AP-636 of the maps).
   */
  protected readonly otherNames = computed(() =>
    (this.road.hasValue() ? this.road.value().otherNames : []).map((other) => ({
      name: other.name,
      range: other.kind === 'STRETCH' ? this.formats.kmRange(other.kmFrom, other.kmTo) : null,
      also: other.kind === 'ALSO',
    })),
  );
  /** What sharing the page calls it: "AP-68 ahora", and the state of the road. */
  protected readonly shareTitle = computed(
    () => $localize`:@@road.shareTitle:${this.roadCode()}:road: ahora`,
  );
  protected readonly shareText = computed(
    () => $localize`:@@road.shareText:Estado de la ${this.roadCode()}:road: ahora, en Bidean`,
  );
  protected readonly roadsPath = '/' + pagePath('roads', currentLang());

  constructor() {
    this.memory.keep(() => ({
      way: this.way(),
      works: this.worksUnfolded(),
      history: this.historyWanted || this.history() !== undefined,
    }));

    // A link, or a marker on the strip, may point at works that are folded away. They are unfolded
    // before the page is drawn, so that the card is there to scroll to.
    effect(() => {
      const id = this.focusedId();
      if (id !== this.unfoldedFor) {
        this.unfoldedFor = id;
        const at = untracked(() => this.inForce().findIndex((incident) => incident.id === id));
        if (at >= untracked(this.kept)) {
          this.worksUnfolded.set(true);
        }
      }
    });

    // The strip stays in sight over the list, slimmer: set up whenever the strip is drawn.
    afterRenderEffect((onCleanup) => {
      const mark = this.stripMark()?.nativeElement;
      const slot = this.stripSlot()?.nativeElement;
      if (mark && slot) {
        onCleanup(slimWhileStuck(mark, slot));
      }
    });

    afterRenderEffect(() => {
      const id = this.focusedId();
      if (id !== this.shownFocus) {
        this.shownFocus = id;
        // Whatever was outlined belongs to the incident before.
        this.stopFlash();
        // Come back to, the page is put where it was left (scroll-return.ts), which need not be
        // where the incident is: the visitor had read on from it.
        if (id !== null && !cameBack(this.router)) {
          this.bringIntoView(id);
        }
      }
    });

    reloadOnLiveRevision(() => {
      this.road.reload();
      this.incidents.reload();
      this.passList.reload();
    });
    reloadCamerasEveryMinute(() => this.cameraList.reload());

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

  /** An incident was picked on the strip: focused as a card pressed would be. */
  protected select(ids: string[]): void {
    const [id] = ids;
    if (id === this.focusedId()) {
      // The URL already says so, and would not change: only the card is brought back into view.
      this.bringIntoView(id);
      return;
    }
    void this.router.navigate([], {
      relativeTo: this.route,
      fragment: `incident-${id}`,
      scroll: 'manual',
    });
  }

  /**
   * Scrolls to the focused card when it is out of sight, and then outlines it for a moment to show
   * where it is. A card in sight, pressed say, only takes the focused look.
   */
  private bringIntoView(id: string): void {
    const card = this.document.getElementById(`incident-${id}`);
    if (!card) {
      return;
    }
    const { top, bottom } = card.getBoundingClientRect();
    const view = this.document.defaultView;
    // The header covers the top of the page, and the strip the cards under it: the page keeps the
    // first clear (scroll-padding-top) and each card the second (scroll-margin-top).
    const px = (length: string | undefined) => parseFloat(length ?? '') || 0;
    const clear =
      px(view?.getComputedStyle(this.document.documentElement).scrollPaddingTop) +
      px(view?.getComputedStyle(card).scrollMarginTop);
    if (view && (top < clear || bottom > view.innerHeight)) {
      card.scrollIntoView({ behavior: this.scrolling(), block: 'center' });
      this.flash(card);
    }
  }

  /** Outlines one card for a moment. */
  private flash(card: HTMLElement): void {
    this.stopFlash();
    card.classList.add('highlight');
    this.flashTimer = setTimeout(() => card.classList.remove('highlight'), 2500);
  }

  private stopFlash(): void {
    clearTimeout(this.flashTimer);
    for (const card of this.document.querySelectorAll('.incident-card.highlight')) {
      card.classList.remove('highlight');
    }
  }

  private flashTimer?: ReturnType<typeof setTimeout>;

  /** Brings the map into view, where it lies under the list: it already shows the incident in focus. */
  protected showMap(): void {
    this.mapArea()?.nativeElement.scrollIntoView({ behavior: this.scrolling(), block: 'start' });
  }

  /**
   * How the page goes to what it shows: gliding there, or at once for whoever has asked their system
   * for less motion. The styles' own rule for it (styles.scss) does not reach a scroll asked for here.
   */
  private scrolling(): ScrollBehavior {
    const less = this.document.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)');
    return less?.matches ? 'auto' : 'smooth';
  }

  protected openCamera(id: string): void {
    this.grid()?.reveal(id);
  }
}
