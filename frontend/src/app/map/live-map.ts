import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import type {
  ExpressionSpecification,
  GeoJSONSource,
  LineLayerSpecification,
  LngLatBoundsLike,
  Map as MapLibreMap,
  MapGeoJSONFeature,
  PointLike,
  Popup,
} from 'maplibre-gl';
import {
  BoundingBox,
  FeatureCollectionCameraProperties,
  FeatureCollectionIncidentProperties,
  Geometry,
  MountainPass,
  MultiLineStringGeometry,
} from '../api/models';
import { oldSnapshot, snapshotUrl } from '../core/camera-snapshots';
import { Formats } from '../core/format';
import { LonLat, circle } from '../core/geo';
import {
  INCIDENT_TYPES,
  IncidentType,
  CLOSURE_PLANNED,
  Incident,
  ROAD_CLOSED,
  closesRoad,
  directionLabel,
  incidentDetail,
  isNews,
} from '../core/incidents';
import { currentLang, pagePath } from '../core/locale';
import {
  PASS_COLORS,
  PASS_OPEN_COLOR,
  PASS_STATES,
  passCause,
  passName,
  passStates,
  restricted,
  worstState,
} from '../core/passes';
import { roadCodeSpellings, roadNetwork, roadSlug } from '../core/road-code';
import { Theme } from '../core/theme';
import { Icon } from '../shared/icon';
import { AERIAL_FROM_ZOOM, AerialPhoto, addAerial, showAerial } from './aerial';
import { crossClose } from './close-button';
import { addLimit, paintLimits } from './limits';
import { MapCredits } from './map-credits';
import { mapStrings } from './map-strings';
import { shiftIntoView } from './popup-room';
import { Region, addRegion, labelsOver, loadEuskadi, shadeRegion } from './region';
import { basqueList } from '../core/basque';
import { TYPE_COLORS } from './type-colors';

/** The Basque Country, with a little margin. */
const REGION: LngLatBoundsLike = [
  [-3.45, 42.47],
  [-1.73, 43.46],
];

const STYLES = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
};

type Layer = 'incidents' | 'roadworks' | 'cameras';

/**
 * The base map's road names, each with its code as `ref`, written the way Bidean writes them (AP-68,
 * BI-631, N-634): the tiles themselves can draw a road.
 */
const ROAD_NAMES = { source: 'openmaptiles', 'source-layer': 'transportation_name' } as const;

/** The theme's primary colour, light and dark: the page's road, not an incident. */
const ROAD_COLORS = { light: '#005cbb', dark: '#abc7ff' };

/** What is kept between a popup and the edges of its map. */
const POPUP_MARGIN_PX = 8;

/** The least a camera's picture is left with in a popup, on a map too short for all of it. */
const MIN_PICTURE_PX = 112;

/**
 * Below their most detailed zoom, the base map's tiles leave pieces of a road out: stretches of a long
 * one, and minor roads altogether. Until then the road is drawn through its kilometre points, when
 * Bidean knows them; from then on the tiles have it whole, and the rough trace would stray from it.
 */
const TRACE_UNTIL_ZOOM = 14;

/**
 * Whether a tile's road is the one with that code, in any spelling. A `ref` may name several roads
 * that share the carriageway (`N-I;A-15`), so the code is looked for between semicolons.
 */
function roadFilter(code: string | null): ExpressionSpecification {
  const ref: ExpressionSpecification = ['concat', ';', ['get', 'ref'], ';'];
  return [
    'any',
    ...(code ? roadCodeSpellings(code) : []).map((spelling): ExpressionSpecification => [
      'in',
      `;${spelling};`,
      ref,
    ]),
  ];
}

const LINE = ['==', ['geometry-type'], 'LineString'];
const POINT = ['==', ['geometry-type'], 'Point'];
const CLOSED = ['==', ['get', 'closed'], true];
const OPEN = ['!=', ['get', 'closed'], true];
const UPCOMING = ['==', ['get', 'upcoming'], true];
const IN_FORCE = ['!=', ['get', 'upcoming'], true];

/**
 * What each incident layer draws, before the visitor's toggles. An incident placed at its kilometre is
 * drawn as one the feed gives coordinates for: the feed's own coordinates come from the kilometre, and
 * agree with it to a few metres (docs/data-sources.md); the popup says how it was placed.
 *
 * A closed road is the one thing on the map that changes a route, so it alone has marks of its own:
 * the no-entry sign in place of the dot, and a dashed stretch in place of the line, in the colour of
 * what closes it.
 *
 * The map is of what is happening now. An incident announced and not started is on it only when a
 * page puts it there (the one a link points at), and then as a hollow ring or a faint stretch, never
 * with the marks of a road that is closed: it is not yet.
 */
const INCIDENT_LAYERS: Record<string, unknown[]> = {
  'incident-lines-casing': LINE,
  'incident-lines': ['all', LINE, ['any', OPEN, UPCOMING]],
  'incident-lines-closed': ['all', LINE, CLOSED, IN_FORCE],
  'incident-points': ['all', POINT, ['any', OPEN, UPCOMING]],
  'incident-closed': ['all', POINT, CLOSED, IN_FORCE],
};

const CLOSED_IMAGE = 'road-closed';

/**
 * From this zoom the cameras are drawn on a map of the whole region: farther out its hundreds of
 * them would bury what is happening on the roads.
 */
const CAMERAS_FROM_ZOOM = 8;

/**
 * The room kept around the incident the map goes to. Most of it above, where its popup opens: the
 * buttons along the top take some sixty pixels, and the popup the best part of two hundred.
 */
const FOCUS_PADDING = { top: 190, bottom: 40, left: 60, right: 60 };

/** A road closed now: one announced to close is not, and is drawn as any other announced incident. */
function closedNow(feature: Incident): boolean {
  return closesRoad(feature) && !feature.properties.upcoming;
}

/** Each map's legend panel gets its own id, for its toggle to point at. */
let legends = 0;

/** A road the visitor follows, as the map draws and names it. */
export interface FollowedLine {
  road: string;
  course: MultiLineStringGeometry;
  /**
   * What the line is called: the road by its ends, such as "Irun – Ortuella", or the stretch of it
   * that the line is of, such as "km 88,5–103,6"; null when neither is known.
   */
  ends: string | null;
}

/** How far from a followed road's thin line a press still counts as on it, in pixels. */
const LINE_REACH_PX = 7;

/**
 * Live incidents and cameras on a MapLibre map with OpenFreeMap tiles (no API key, no tracking), or
 * over geoEuskadi's aerial photo when the visitor asks for it. MapLibre needs a browser, so the map is
 * created after the first render and only there; the server renders an empty frame of the same size.
 */
@Component({
  selector: 'bd-live-map',
  imports: [Icon, MapCredits],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './live-map.html',
  styleUrl: './live-map.scss',
  // Escape closes the legend wherever the focus is: Safari leaves none on a button that is clicked.
  host: { '(document:keydown.escape)': 'legendOpen.set(false)' },
})
export class LiveMap {
  readonly incidents = input<FeatureCollectionIncidentProperties | null>(null);
  readonly cameras = input<FeatureCollectionCameraProperties | null>(null);
  /** Mountain passes: those that ask for caution or chains, or are closed, show as triangles. */
  readonly passes = input<MountainPass[] | null>(null);
  /** The open passes too, smaller: for the map of them all, where an open pass is what was asked. */
  readonly openPasses = input(false);
  /** The buttons that show and hide incidents, roadworks and cameras: none on a map that has none. */
  readonly layerToggles = input(true);
  /** Whole region, or zoomed to what is on the map (a road's page). */
  readonly fit = input<'region' | 'features'>('region');
  /**
   * What the map is fitted to, such as the road code. The router reuses a page when only its
   * parameter changes, so a new key is what tells the map to fit the new road.
   */
  readonly fitKey = input<string | null>(null);
  /** A road to draw over the base map, by its code. */
  readonly road = input<string | null>(null);
  /**
   * Where that road lies, framed together with what is on it. Undefined while it is not known yet, so
   * that the map does not frame the road twice; null when nothing on the road has a position.
   */
  readonly bounds = input<BoundingBox | null | undefined>(null);
  /** That road's trace: through its kilometre points, drawn when zoomed out; or its exact course. */
  readonly trace = input<MultiLineStringGeometry | null>(null);
  /** Whether the trace is the road's exact course (OpenStreetMap's), to be drawn alone at every zoom. */
  readonly traceExact = input(false);
  /**
   * The roads the visitor follows, where each runs: drawn as lines under everything else, on a map
   * of the region. A few lines that are theirs, where the whole network would bury the incidents.
   * Alike and unnamed, they say which is which when asked: pressed, a line names its road and leads
   * to its page.
   */
  readonly followed = input<readonly FollowedLine[]>([]);
  /**
   * The rest of a drive: what it goes along that is none of those roads, as a thin dashed line under
   * them, so that the drive is seen whole from the place it leaves to the one it reaches. Nothing to
   * press: there is nothing to tell of it.
   */
  readonly rest = input<MultiLineStringGeometry | null>(null);
  /**
   * One of those roads, pointed at from outside the map, as from the list of them beside it: its line
   * stands out and the others fade. A line under the pointer does the same.
   */
  readonly pointed = input<string | null>(null);
  private readonly hovered = signal<string | null>(null);
  /** The followed road whose line was pressed, while the popup that names it is open. */
  private readonly pressed = signal<string | null>(null);
  /** The one that stands out: pointed at from outside first, then the one pressed, then hovered. */
  private readonly standsOut = computed(() => this.pointed() ?? this.pressed() ?? this.hovered());
  /** An incident to go to, with its popup open: the one a road's page shows in place. */
  readonly focus = input<string | null>(null);
  /** The visitor, and how far around them the page looks: a dot in a dashed circle. */
  readonly here = input<{ at: LonLat; radius: number } | null>(null);
  /** The limit of the ground the page is about, a town's: a dashed line, as the visitor's circle is. */
  readonly area = input<MultiLineStringGeometry | null>(null);
  readonly label = input.required<string>();

  private readonly container = viewChild.required<ElementRef<HTMLElement>>('container');
  private readonly host: HTMLElement = inject(ElementRef).nativeElement;
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly theme = inject(Theme);
  /** The ground under the marks: the base map's, or the aerial photo. */
  protected readonly aerial = inject(AerialPhoto);
  /** Whether the map is farther out than the photo shows from: a satellite picture is under it. */
  private readonly satellite = signal(false);
  /** Whose picture is on the map, for its credit: geoEuskadi's photo, the satellite's, or none. */
  protected readonly picture = computed(() =>
    !this.aerial.shown() ? null : this.satellite() ? 'satellite' : 'aerial',
  );
  private readonly lang = currentLang();
  private readonly formats = new Formats(this.lang);

  private map?: MapLibreMap;
  private popup?: Popup;
  private region?: Region;
  private style = '';
  /** Key of the last fit; undefined until the first one. */
  private fittedKey?: string | null;
  /** The same, for what waits for the fit: going to an incident before it would be undone. */
  private readonly framedKey = signal<string | null | undefined>(undefined);
  /** The incident last gone to, and whether the open popup is its. */
  private focusShown: string | null = null;
  private focusPopup = false;
  private destroyed = false;

  protected readonly ready = signal(false);
  protected readonly failed = signal(false);
  protected readonly visible = signal<Record<Layer, boolean>>({
    incidents: true,
    roadworks: true,
    cameras: true,
  });

  /** Closed at first: open, on a phone, it would cover much of the map. */
  protected readonly legendOpen = signal(false);
  protected readonly legendId = `map-legend-${legends++}`;
  /**
   * The kinds of incident on the map now, as the layer toggles leave it, most serious first; those that
   * share a colour on one line: "Accidentes, averías y retenciones".
   */
  protected readonly legendTypes = computed(() => {
    const visible = this.visible();
    const types = new Set<IncidentType>();
    for (const feature of this.incidents()?.features ?? []) {
      const type = feature.properties.type;
      const shown = isNews(feature) ? visible.incidents : visible.roadworks;
      const drawn = drawable(feature.geometry);
      // A closed road has its type's colour in its dashed stretch alone: the sign is the same
      // whatever closes the road, and a colour that is nowhere on the map has nothing to explain.
      const coloured = closedNow(feature)
        ? drawn.some((geometry) => geometry.type === 'LineString')
        : drawn.length > 0;
      if (shown && coloured) {
        types.add(type);
      }
    }
    const byColor = new Map<string, string[]>();
    for (const type of [...types].sort((a, b) => INCIDENT_TYPES[a].rank - INCIDENT_TYPES[b].rank)) {
      const labels = byColor.get(TYPE_COLORS[type]) ?? [];
      // Lower case after the first: they read as one phrase.
      labels.push(
        labels.length === 0
          ? INCIDENT_TYPES[type].many
          : INCIDENT_TYPES[type].many.toLocaleLowerCase(this.lang),
      );
      byColor.set(TYPE_COLORS[type], labels);
    }
    // Browsers have no Basque lists: "a, b eta c" by hand (basque.ts).
    const intlList = new Intl.ListFormat(this.lang, { type: 'conjunction' });
    const list = {
      format: (items: string[]) =>
        this.lang === 'eu' ? basqueList(items) : intlList.format(items),
    };
    return [...byColor].map(([color, labels]) => ({ color, label: list.format(labels) }));
  });
  /**
   * The passes on the map: those that ask something of a driver, and the open ones when asked for.
   * The bulletin gives no place for a pass or two, which are then on the list and not on the map.
   */
  private readonly passesShown = computed(() =>
    (this.passes() ?? []).filter(
      (pass) =>
        pass.longitude !== null &&
        pass.latitude !== null &&
        (this.openPasses() || restricted(pass)),
    ),
  );
  /** The states of the passes on the map, least restrictive first, for the legend. */
  protected readonly legendPasses = computed(() => {
    const shown = new Set(this.passesShown().map(worstState));
    return (['OPEN', 'CAUTION', 'CHAINS', 'CLOSED'] as const)
      .filter((state) => shown.has(state))
      .map((state) => ({
        color: state === 'OPEN' ? PASS_OPEN_COLOR : PASS_COLORS[state],
        label: $localize`:@@map.legend.pass:Puerto: ${PASS_STATES[state].label.toLowerCase()}:state:`,
      }));
  });
  /** Whether a closed road is on the map, as the layer toggles leave it. */
  protected readonly legendClosed = computed(() => {
    const visible = this.visible();
    return (this.incidents()?.features ?? []).some(
      (feature) => closedNow(feature) && visible.incidents && drawable(feature.geometry).length > 0,
    );
  });
  protected readonly closedLabel = ROAD_CLOSED;
  /** Whether an incident announced and not started is on the map, as the layer toggles leave it. */
  protected readonly legendUpcoming = computed(() => {
    const visible = this.visible();
    return (this.incidents()?.features ?? []).some(
      (feature) =>
        feature.properties.upcoming &&
        (isNews(feature) ? visible.incidents : visible.roadworks) &&
        drawable(feature.geometry).length > 0,
    );
  });
  /** Whether the map is too far out for the cameras of a map of the region to be drawn. */
  private readonly farOut = signal(false);
  private readonly camerasOn = computed(
    () =>
      this.visible().cameras &&
      (this.cameras()?.features ?? []).some((feature) => feature.geometry !== null),
  );
  /**
   * The cameras are switched on and not one is drawn: the map is farther out than they show from. As
   * it opens that depends on how wide the map is (a phone's is, a wide window's is not), so the map
   * says it: a button that reads "cameras", pressed, over a map with none, explains nothing.
   */
  protected readonly camerasFar = computed(
    () => this.fit() === 'region' && this.farOut() && this.camerasOn(),
  );
  protected readonly camerasNoteId = `map-cameras-far-${legends}`;
  protected readonly legendCameras = computed(() => this.camerasOn() && !this.camerasFar());
  /** The map's own colours, for the legend to draw its marks with. */
  protected readonly palette = computed(() => {
    const dark = this.theme.dark();
    return {
      halo: dark ? '#1d1d1f' : '#ffffff',
      camera: dark ? '#b0bec5' : '#37474f',
      road: dark ? ROAD_COLORS.dark : ROAD_COLORS.light,
      closed: TYPE_COLORS.CLOSURE,
    };
  });

  constructor() {
    afterNextRender(() => {
      this.create().catch(() => this.failed.set(true));
    });

    // Every map holds a WebGL context, and browsers allow only a few: release it with the page.
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.popup?.remove();
      this.map?.remove();
    });

    effect(() => {
      const incidents = this.incidents();
      const cameras = this.cameras();
      if (this.ready()) {
        this.setData(incidents, cameras);
      }
    });

    effect(() => {
      const incidents = this.incidents();
      const cameras = this.cameras();
      const bounds = this.bounds();
      if (this.ready()) {
        this.frame(incidents, cameras, bounds);
      }
    });

    effect(() => {
      const focus = this.focus();
      const incidents = this.incidents();
      const framed = this.fit() === 'region' || this.framedKey() === this.fitKey();
      if (this.ready() && framed) {
        this.applyFocus(focus, incidents);
      }
    });

    effect(() => {
      const road = this.road();
      const trace = this.trace();
      const exact = this.traceExact();
      if (this.ready()) {
        this.applyRoad(road, trace, exact);
      }
    });

    effect(() => {
      const followed = this.followed();
      if (this.ready()) {
        this.applyFollowed(followed);
      }
    });

    effect(() => {
      const rest = this.rest();
      if (this.ready()) {
        this.applyRest(rest);
      }
    });

    effect(() => {
      const road = this.standsOut();
      const followed = this.followed();
      if (this.ready()) {
        this.applyPointed(road, followed);
      }
    });

    effect(() => {
      const passes = this.passesShown();
      if (this.ready()) {
        this.setPasses(passes);
      }
    });

    effect(() => {
      const here = this.here();
      if (this.ready()) {
        this.applyHere(here);
      }
    });

    effect(() => {
      const area = this.area();
      if (this.ready()) {
        this.applyArea(area);
      }
    });

    effect(() => {
      const style = this.theme.dark() ? STYLES.dark : STYLES.light;
      if (this.ready() && style !== this.style) {
        // A full reload, not a diff: a diff would drop the incident layers, which the base style
        // does not have. They are added back on style.load.
        this.style = style;
        this.map?.setStyle(style, { diff: false });
      }
    });

    effect(() => {
      const visible = this.visible();
      if (this.ready()) {
        this.applyVisibility(visible);
      }
    });

    effect(() => {
      const shown = this.aerial.shown();
      const map = this.map;
      if (this.ready() && map) {
        showAerial(map, shown);
        // Not for every line pointed at: only when the ground under the lines changes.
        untracked(() => this.applyGround(map, shown));
      }
    });
  }

  protected toggle(layer: Layer): void {
    this.visible.update((visible) => ({ ...visible, [layer]: !visible[layer] }));
  }

  private async create(): Promise<void> {
    this.loadStylesheet();
    const [maplibre, region] = await Promise.all([import('maplibre-gl'), loadEuskadi()]);
    if (this.destroyed) {
      return;
    }
    this.region = region;
    maplibre.setWorkerUrl(new URL('maplibre/maplibre-gl-worker.mjs', this.document.baseURI).href);

    this.style = this.theme.dark() ? STYLES.dark : STYLES.light;
    const map = new maplibre.Map({
      container: this.container().nativeElement,
      style: this.style,
      bounds: REGION,
      fitBoundsOptions: { padding: 16 },
      // The credits are in a line under the map (MapCredits), not in a box over it.
      attributionControl: false,
      locale: mapStrings(),
      // On touch screens one finger scrolls the page; two move the map.
      cooperativeGestures: globalThis.matchMedia?.('(pointer: coarse)').matches ?? false,
      dragRotate: false,
      pitchWithRotate: false,
    });
    map.addControl(new maplibre.NavigationControl({ showCompass: false }), 'top-right');
    // On a phone the map is a strip of the page that wants two fingers: full screen, one moves it
    // (MapLibre lets go of the two-finger rule there). The whole of this element goes, so the layer
    // buttons, the legend and the credits under the map go with it. Where the browser has no full
    // screen for a page's element, an iPhone's, MapLibre lays it over the page instead; told so
    // here, as left to guess from what the browser lacks it opened that way but could not leave.
    const native =
      this.document.fullscreenEnabled ||
      (this.document as { webkitFullscreenEnabled?: boolean }).webkitFullscreenEnabled === true;
    map.addControl(
      new maplibre.FullscreenControl({ container: this.host, pseudo: !native }),
      'top-right',
    );
    map.touchZoomRotate.disableRotation();
    this.map = map;
    this.popup = new maplibre.Popup({
      closeButton: true,
      // No wider than the map leaves room for, a margin at each side: a narrow phone's is narrower.
      maxWidth: `min(18rem, calc(100% - ${2 * POPUP_MARGIN_PX}px))`,
      offset: 10,
    });
    this.popup.on('open', () => crossClose(this.popup?.getElement()));
    // Told only when it crosses the line: the signal keeps still while the map zooms on one side.
    const far = () => {
      this.farOut.set(map.getZoom() < CAMERAS_FROM_ZOOM);
      this.satellite.set(map.getZoom() < AERIAL_FROM_ZOOM);
    };
    map.on('zoom', far);
    map.on('load', far);
    far();

    // Fired for the first style and again after every theme switch, which replaces all layers.
    map.on('style.load', () => {
      this.addLayers(map);
      this.setData(this.incidents(), this.cameras());
      this.setPasses(this.passesShown());
      this.applyVisibility(this.visible());
      this.ready.set(true);
    });

    // The dark base style refers to a few sprite images it does not ship; a blank one avoids warnings.
    map.setMissingStyleImageResolver((id) => {
      if (!map.hasImage(id)) {
        map.addImage(id, { width: 1, height: 1, data: new Uint8Array(4) });
      }
    });

    // What a click would open: an incident, a camera or a pass, or else a followed road's line,
    // which stands out under the pointer.
    map.on('mousemove', (event) => {
      const mark = this.featureAt(map, event.point);
      const line = mark ? undefined : this.followedAt(map, event.point);
      map.getCanvas().style.cursor = mark || line ? 'pointer' : '';
      this.hovered.set(line ? String(line.properties['road']) : null);
    });
    map.on('mouseout', () => this.hovered.set(null));
    this.popup.on('close', () => {
      this.focusPopup = false;
      // A finger leaves no pointer behind to move away: the line it pressed lets go with its popup.
      this.pressed.set(null);
      this.hovered.set(null);
    });

    map.on('click', (event) => {
      const feature = this.featureAt(map, event.point);
      if (feature) {
        const kind =
          feature.layer.id === 'cameras'
            ? 'camera'
            : feature.layer.id === 'passes'
              ? 'pass'
              : 'incident';
        this.pressed.set(null);
        this.popup
          ?.setLngLat(event.lngLat)
          .setDOMContent(this.describe(kind, feature.properties))
          .addTo(map);
        this.showWhole(map);
        return;
      }
      const line = this.followedAt(map, event.point);
      if (line) {
        this.popup
          ?.setLngLat(event.lngLat)
          .setDOMContent(this.describe('road', line.properties))
          .addTo(map);
        this.showWhole(map);
        // After the popup is up: opening it closes the one before, which lets go of its own line.
        this.pressed.set(String(line.properties['road']));
      }
    });
  }

  /**
   * The followed road whose line lies at a point of the map, or near enough: a line a few pixels
   * wide is no target for a finger.
   */
  private followedAt(map: MapLibreMap, point: PointLike): MapGeoJSONFeature | undefined {
    if (!map.getLayer('followed')) {
      return undefined;
    }
    const [x, y] = Array.isArray(point) ? point : [point.x, point.y];
    return map.queryRenderedFeatures(
      [
        [x - LINE_REACH_PX, y - LINE_REACH_PX],
        [x + LINE_REACH_PX, y + LINE_REACH_PX],
      ],
      { layers: ['followed'] },
    )[0];
  }

  /**
   * Brings the popup a press has just opened wholly into the map. MapLibre opens one towards the side
   * of its mark with more room, which on a small map, a phone's, is often not room enough: it was cut
   * off at the map's edge, and the button that closes it with it. Where the map is too short for a
   * camera's popup, its picture gives up the height that is missing; then the map moves by what still
   * lies outside. Not for the popup of an incident the page goes to: the map is on its way there.
   */
  private showWhole(map: MapLibreMap): void {
    const popup = this.popup?.getElement();
    if (!popup) {
      return;
    }
    const container = map.getContainer();
    // The browser has just scrolled the map's own box to show what took the focus in the popup, where
    // that lay outside, and MapLibre puts it back a moment later: measured as it will be then.
    container.scrollTo(0, 0);
    const room = container.getBoundingClientRect();
    const picture = popup.querySelector<HTMLElement>('.popup-image');
    const missing = popup.getBoundingClientRect().height - (room.height - 2 * POPUP_MARGIN_PX);
    if (picture && missing > 0) {
      const height = Math.max(MIN_PICTURE_PX, picture.getBoundingClientRect().height - missing);
      picture.style.height = `${height}px`;
    }
    const [right, down] = shiftIntoView(popup.getBoundingClientRect(), room, POPUP_MARGIN_PX);
    if (right !== 0 || down !== 0) {
      map.panBy([right, down], { duration: 300 });
    }
  }

  /** The pass, incident or camera at a point of the map. */
  private featureAt(map: MapLibreMap, point: PointLike): MapGeoJSONFeature | undefined {
    // The lines' casing too: it is what lies between the dashes of a closed stretch.
    const layers = ['passes', ...Object.keys(INCIDENT_LAYERS), 'cameras'];
    return map.queryRenderedFeatures(point, { layers: layers.filter((id) => map.getLayer(id)) })[0];
  }

  private loadStylesheet(): void {
    if (this.document.getElementById('maplibre-css')) {
      return;
    }
    const link = this.document.createElement('link');
    link.id = 'maplibre-css';
    link.rel = 'stylesheet';
    link.href = 'maplibre.css';
    this.document.head.appendChild(link);
  }

  private addLayers(map: MapLibreMap): void {
    const empty = { type: 'FeatureCollection' as const, features: [] };
    map.addSource('incidents', { type: 'geojson', data: empty });
    map.addSource('cameras', { type: 'geojson', data: empty });

    const color = [
      'match',
      ['get', 'type'],
      ...Object.entries(TYPE_COLORS).flat(),
      TYPE_COLORS.OTHER,
    ] as unknown as string;
    const halo = this.theme.dark() ? '#1d1d1f' : '#ffffff';

    // Right above the base map's roads, bridges included, and under its labels, so that town and
    // road names stay readable on top of the road.
    const labels = labelsOver(map);

    // The aerial photo first, to lie under everything of Bidean's: it takes the place of the base
    // map's ground and roads, and keeps its names.
    addAerial(map, labels, this.aerial.shown());

    // Outside the Basque Country dimmed, under the road and everything else of Bidean's.
    if (this.region) {
      addRegion(map, this.region, this.theme.dark() || this.aerial.shown(), labels);
    }

    const road: Pick<LineLayerSpecification, 'layout' | 'paint'> = {
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        // Opaque: where the trace and the tiles overlap, a translucent road would look darker.
        'line-color': this.theme.dark() ? ROAD_COLORS.dark : ROAD_COLORS.light,
        'line-width': ['interpolate', ['linear'], ['zoom'], 6, 4, 10, 7, 14, 14],
      },
    };
    // The rest of a drive, under the roads of it that are followed: thinner still, and dashed.
    map.addSource('rest', { type: 'geojson', data: empty });
    map.addLayer(
      {
        id: 'rest',
        type: 'line',
        source: 'rest',
        // Cut square: rounded, the ends of the dashes would close the gaps between them.
        layout: { 'line-cap': 'butt', 'line-join': 'round' },
        paint: {
          'line-color': road.paint!['line-color'] as string,
          'line-width': ['interpolate', ['linear'], ['zoom'], 6, 1.5, 10, 2.5, 14, 4],
          'line-dasharray': [2, 2],
        },
      },
      labels,
    );
    this.applyRest(this.rest());

    // The visitor's own roads, thinner than the road a page is about: several lines, and the
    // incidents on them are what the map is for.
    map.addSource('followed', { type: 'geojson', data: empty });
    map.addLayer(
      {
        id: 'followed',
        type: 'line',
        source: 'followed',
        layout: road.layout,
        paint: {
          'line-color': road.paint!['line-color'] as string,
          'line-width': ['interpolate', ['linear'], ['zoom'], 6, 2.5, 10, 4.5, 14, 9],
        },
      },
      labels,
    );
    // The one pointed at, over the others and wider: which line is which, said by looking.
    map.addLayer(
      {
        id: 'followed-pointed',
        type: 'line',
        source: 'followed',
        filter: ['==', ['get', 'road'], ''],
        layout: road.layout,
        paint: {
          'line-color': road.paint!['line-color'] as string,
          'line-width': ['interpolate', ['linear'], ['zoom'], 6, 5, 10, 8, 14, 14],
        },
      },
      labels,
    );
    this.applyFollowed(this.followed());
    this.applyPointed(this.standsOut(), this.followed());

    map.addSource('road-trace', { type: 'geojson', data: empty });
    map.addLayer(
      { id: 'road-trace', type: 'line', source: 'road-trace', maxzoom: TRACE_UNTIL_ZOOM, ...road },
      labels,
    );
    map.addLayer(
      { id: 'road', type: 'line', ...ROAD_NAMES, filter: roadFilter(null), ...road },
      labels,
    );
    this.applyRoad(this.road(), this.trace(), this.traceExact());
    this.applyGround(map, this.aerial.shown());

    const here = this.theme.dark() ? ROAD_COLORS.dark : ROAD_COLORS.light;
    map.addSource('here', { type: 'geojson', data: empty });
    addLimit(map, 'here-radius', 'here', ['==', ['geometry-type'], 'LineString']);
    // Under the incidents and the cameras, like the circle: it says where the page looks, no more.
    map.addSource('area', { type: 'geojson', data: empty });
    addLimit(map, 'area-limit', 'area');
    this.applyArea(this.area());
    paintLimits(map, here, this.aerial.shown());

    map.addLayer({
      id: 'cameras',
      type: 'circle',
      source: 'cameras',
      // Across the whole region cameras would be noise; on a road's map they are the point.
      minzoom: this.fit() === 'features' ? 0 : CAMERAS_FROM_ZOOM,
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 8, 3, 13, 6],
        'circle-color': this.theme.dark() ? '#b0bec5' : '#37474f',
        'circle-stroke-color': halo,
        'circle-stroke-width': 1.5,
      },
    });
    map.addLayer({
      id: 'incident-lines-casing',
      type: 'line',
      source: 'incidents',
      filter: INCIDENT_LAYERS['incident-lines-casing'] as never,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': this.casing(this.road()),
        'line-width': ['interpolate', ['linear'], ['zoom'], 7, 5, 14, 11],
      },
    });
    map.addLayer({
      id: 'incident-lines',
      type: 'line',
      source: 'incidents',
      filter: INCIDENT_LAYERS['incident-lines'] as never,
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': color,
        'line-width': ['interpolate', ['linear'], ['zoom'], 7, 3, 14, 7],
        'line-opacity': ['case', UPCOMING, 0.45, 1] as never,
      },
    });
    map.addLayer({
      id: 'incident-lines-closed',
      type: 'line',
      source: 'incidents',
      filter: INCIDENT_LAYERS['incident-lines-closed'] as never,
      // Square ends: round ones would fill the gaps between the dashes.
      layout: { 'line-cap': 'butt', 'line-join': 'round' },
      paint: {
        'line-color': color,
        'line-width': ['interpolate', ['linear'], ['zoom'], 7, 3, 14, 7],
        'line-dasharray': [2, 1],
      },
    });
    map.addLayer({
      id: 'incident-points',
      type: 'circle',
      source: 'incidents',
      filter: INCIDENT_LAYERS['incident-points'] as never,
      layout: { 'circle-sort-key': ['-', 10, ['get', 'rank']] },
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 7, 5, 14, 10],
        // Announced and not started: a ring of its colour, hollow.
        'circle-color': ['case', UPCOMING, halo, color] as never,
        'circle-stroke-color': ['case', UPCOMING, color, halo] as never,
        'circle-stroke-width': ['case', UPCOMING, 3.5, 2] as never,
      },
    });
    // Over the dots: among many roadworks, the closed road is the one to be seen.
    this.addClosedImage(map, halo);
    map.addLayer({
      id: 'incident-closed',
      type: 'symbol',
      source: 'incidents',
      filter: INCIDENT_LAYERS['incident-closed'] as never,
      layout: {
        'icon-image': CLOSED_IMAGE,
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        'icon-size': ['interpolate', ['linear'], ['zoom'], 7, 0.8, 14, 1.2],
      },
    });
    // Passes above incidents: few, and in winter what decides a route.
    this.addPassImages(map, halo);
    map.addSource('passes', { type: 'geojson', data: empty });
    map.addLayer({
      id: 'passes',
      type: 'symbol',
      source: 'passes',
      layout: {
        'icon-image': ['concat', 'pass-', ['get', 'worst']],
        'icon-allow-overlap': true,
        'icon-ignore-placement': true,
        // An open pass is there to be found, not to be seen first.
        'icon-size': [
          'interpolate',
          ['linear'],
          ['zoom'],
          7,
          ['case', ['==', ['get', 'worst'], 'OPEN'], 0.5, 0.8],
          14,
          ['case', ['==', ['get', 'worst'], 'OPEN'], 0.8, 1.2],
        ],
        'symbol-sort-key': ['get', 'rank'],
      },
    });

    // On top of everything: where the visitor is matters more than what is under them.
    map.addLayer({
      id: 'here',
      type: 'circle',
      source: 'here',
      filter: ['==', ['geometry-type'], 'Point'],
      paint: {
        'circle-radius': 7,
        'circle-color': here,
        'circle-stroke-color': halo,
        'circle-stroke-width': 2.5,
      },
    });
    this.applyHere(this.here());
  }

  private applyArea(area: MultiLineStringGeometry | null): void {
    this.map
      ?.getSource<GeoJSONSource>('area')
      ?.setData(
        area
          ? { type: 'Feature', geometry: area, properties: {} }
          : { type: 'FeatureCollection', features: [] },
      );
  }

  private applyHere(here: { at: LonLat; radius: number } | null): void {
    this.map?.getSource<GeoJSONSource>('here')?.setData({
      type: 'FeatureCollection',
      features: here
        ? [
            {
              type: 'Feature',
              geometry: { type: 'Point', coordinates: [...here.at] },
              properties: {},
            },
            {
              type: 'Feature',
              geometry: {
                type: 'LineString',
                coordinates: circle(here.at, here.radius).map((position) => [...position]),
              },
              properties: {},
            },
          ]
        : [],
    });
  }

  /** The no-entry sign as it stands on the road: a red disc with a white bar, in the halo of the theme. */
  private addClosedImage(map: MapLibreMap, halo: string): void {
    const size = 48;
    const context = this.document.createElement('canvas').getContext('2d');
    if (map.hasImage(CLOSED_IMAGE) || !context) {
      return;
    }
    context.canvas.width = size;
    context.canvas.height = size;
    const disc = (radius: number, color: string) => {
      context.beginPath();
      context.arc(size / 2, size / 2, radius, 0, 2 * Math.PI);
      context.fillStyle = color;
      context.fill();
    };
    disc(size / 2 - 1, halo);
    disc(size / 2 - 5, TYPE_COLORS.CLOSURE);
    context.fillStyle = '#ffffff';
    context.fillRect(size / 2 - 13, size / 2 - 4, 26, 8);
    map.addImage(CLOSED_IMAGE, context.getImageData(0, 0, size, size), { pixelRatio: 2 });
  }

  /** A triangle per state, as a mountain is drawn, in the halo of the theme. */
  private addPassImages(map: MapLibreMap, halo: string): void {
    const size = 44;
    for (const [state, color] of Object.entries({ ...PASS_COLORS, OPEN: PASS_OPEN_COLOR })) {
      const id = `pass-${state}`;
      const context = this.document.createElement('canvas').getContext('2d');
      if (map.hasImage(id) || !context) {
        continue;
      }
      context.canvas.width = size;
      context.canvas.height = size;
      context.beginPath();
      context.moveTo(size / 2, 5);
      context.lineTo(size - 4, size - 7);
      context.lineTo(4, size - 7);
      context.closePath();
      context.lineJoin = 'round';
      context.lineWidth = 5;
      context.strokeStyle = halo;
      context.stroke();
      context.fillStyle = color;
      context.fill();
      map.addImage(id, context.getImageData(0, 0, size, size), { pixelRatio: 2 });
    }
  }

  private setPasses(passes: MountainPass[]): void {
    const features = passes.map((pass) => {
      const worst = worstState(pass);
      return {
        type: 'Feature' as const,
        geometry: { type: 'Point' as const, coordinates: [pass.longitude, pass.latitude] },
        properties: {
          ...pass,
          worst,
          rank: worst === 'UNKNOWN' ? 0 : PASS_STATES[worst].rank,
        },
      };
    });
    this.map?.getSource<GeoJSONSource>('passes')?.setData({ type: 'FeatureCollection', features });
  }

  private setData(
    incidents: FeatureCollectionIncidentProperties | null,
    cameras: FeatureCollectionCameraProperties | null,
  ): void {
    const map = this.map;
    if (!map?.getSource('incidents')) {
      return;
    }
    const incidentFeatures = (incidents?.features ?? []).flatMap((feature) => {
      const closed = closesRoad(feature);
      const drawn = drawable(feature.geometry);
      return (closedNow(feature) ? closedMarks(drawn) : drawn).map((geometry) => ({
        type: 'Feature' as const,
        geometry,
        properties: {
          ...feature.properties,
          id: feature.id,
          rank: INCIDENT_TYPES[feature.properties.type].rank,
          closed,
        },
      }));
    });
    const cameraFeatures = (cameras?.features ?? [])
      .filter((feature) => feature.geometry !== null)
      .map((feature) => ({
        type: 'Feature' as const,
        geometry: feature.geometry!,
        properties: { ...feature.properties, id: feature.id },
      }));
    map
      .getSource<GeoJSONSource>('incidents')
      ?.setData({ type: 'FeatureCollection', features: incidentFeatures });
    map
      .getSource<GeoJSONSource>('cameras')
      ?.setData({ type: 'FeatureCollection', features: cameraFeatures });
  }

  /**
   * Frames the road and what is on it, once everything has arrived, so that a late answer does not
   * leave the map framing half of it.
   */
  private frame(
    incidents: FeatureCollectionIncidentProperties | null,
    cameras: FeatureCollectionCameraProperties | null,
    road: BoundingBox | null | undefined,
  ): void {
    const map = this.map;
    if (
      !map ||
      this.fit() !== 'features' ||
      incidents === null ||
      cameras === null ||
      road === undefined ||
      this.fittedKey === this.fitKey()
    ) {
      return;
    }
    const positions = [
      ...incidents.features.flatMap((feature) => drawable(feature.geometry)),
      ...cameras.features.flatMap((feature) => (feature.geometry ? [feature.geometry] : [])),
    ].flatMap(positionsOf);
    if (road) {
      positions.push([road.minLon, road.minLat], [road.maxLon, road.maxLat]);
    }
    if (positions.length > 0) {
      this.fittedKey = this.fitKey();
      map.fitBounds(bounds(positions), { padding: 40, maxZoom: 12, animate: false });
      this.framedKey.set(this.fittedKey);
    }
  }

  /** Goes to an incident and opens its popup; once, so that live updates do not undo a pan. */
  private applyFocus(
    id: string | null,
    incidents: FeatureCollectionIncidentProperties | null,
  ): void {
    const map = this.map;
    if (!map || id === this.focusShown) {
      return;
    }
    if (id === null) {
      if (this.focusPopup) {
        this.popup?.remove();
      }
      this.focusShown = null;
      return;
    }
    const feature = incidents?.features.find((candidate) => candidate.id === id);
    if (!feature) {
      // Not on the map yet, or not at all (upcoming works are left out): tried again with new data.
      return;
    }
    this.focusShown = id;
    const positions = drawable(feature.geometry).flatMap(positionsOf);
    if (positions.length === 0) {
      return;
    }
    // Lower than the middle of the map: its popup opens over it, and on a phone's short map it would
    // otherwise reach up under the buttons along the top.
    map.fitBounds(bounds(positions), { padding: FOCUS_PADDING, maxZoom: 13, duration: 600 });
    const at = positions[Math.floor(positions.length / 2)];
    const popup = this.popup;
    if (popup) {
      // Without focusing its link: the browser would scroll the page down to the map, away from the
      // card being read.
      popup.options.focusAfterOpen = false;
      popup
        .setLngLat([at[0], at[1]])
        .setDOMContent(this.describe('incident', { ...feature.properties }))
        .addTo(map);
      popup.options.focusAfterOpen = true;
      this.focusPopup = true;
    }
  }

  /** Draws the roads the visitor follows; none takes their lines away. */
  private applyFollowed(followed: readonly FollowedLine[]): void {
    this.map?.getSource<GeoJSONSource>('followed')?.setData({
      type: 'FeatureCollection',
      features: followed.map(({ road, course, ends }) => ({
        type: 'Feature',
        geometry: course,
        properties: { road, ends },
      })),
    });
  }

  /** Draws the rest of a drive; none takes its line away. */
  private applyRest(rest: MultiLineStringGeometry | null): void {
    this.map?.getSource<GeoJSONSource>('rest')?.setData({
      type: 'FeatureCollection',
      features: rest ? [{ type: 'Feature', geometry: rest, properties: {} }] : [],
    });
  }

  /** Makes one followed road's line stand out and the others fade; none, and all are as they were. */
  private applyPointed(road: string | null, followed: readonly FollowedLine[]): void {
    const map = this.map;
    if (!map?.getLayer('followed-pointed')) {
      return;
    }
    // A road with no line on the map is not pointed at: the others would fade for nothing.
    const drawn = road !== null && followed.some((line) => line.road === road) ? road : null;
    map.setFilter('followed-pointed', ['==', ['get', 'road'], drawn ?? '']);
    map.setPaintProperty('followed', 'line-opacity', drawn ? 0.35 : this.lineOpacity());
  }

  /**
   * How solid a road's line is drawn. Over the aerial photo it lets the road show through from the
   * zoom at which the photo has it as wide as the line: looked at that close, the road is what the
   * photo was asked for.
   */
  private lineOpacity(): ExpressionSpecification | number {
    return this.aerial.shown() ? ['interpolate', ['linear'], ['zoom'], 13, 1, 16, 0.3] : 1;
  }

  /**
   * What depends on the ground under the marks, the base map's or the photo: the shade outside the
   * region, how solid the roads' lines are, and what the dashed limits are painted with.
   */
  private applyGround(map: MapLibreMap, photo: boolean): void {
    shadeRegion(map, this.theme.dark() || photo);
    for (const layer of ['rest', 'followed-pointed', 'road-trace', 'road']) {
      if (map.getLayer(layer)) {
        map.setPaintProperty(layer, 'line-opacity', this.lineOpacity());
      }
    }
    this.applyPointed(this.standsOut(), this.followed());
    paintLimits(map, this.theme.dark() ? ROAD_COLORS.dark : ROAD_COLORS.light, photo);
  }

  /** Draws the page's road, with its trace when it has one. */
  private applyRoad(
    road: string | null,
    trace: MultiLineStringGeometry | null,
    exact: boolean,
  ): void {
    const map = this.map;
    if (!map?.getLayer('road')) {
      return;
    }
    map
      .getSource<GeoJSONSource>('road-trace')
      ?.setData(
        trace
          ? { type: 'Feature', geometry: trace, properties: {} }
          : { type: 'FeatureCollection', features: [] },
      );
    map.setFilter('road', roadFilter(road));
    if (exact) {
      // The road's own course, exact at every zoom: the tiles' pieces would only double it.
      map.setLayerZoomRange('road-trace', 0, 24);
      map.setLayoutProperty('road', 'visibility', 'none');
    } else {
      // An unbroken trace alone draws the road until the tiles have it whole: their pieces, exact,
      // over the trace, straight, looked like a broken road. Where the trace has gaps or there is none
      // (a road with too little history), the tiles fill in at every zoom.
      const unbroken = trace !== null && trace.coordinates.length === 1;
      map.setLayerZoomRange('road-trace', 0, TRACE_UNTIL_ZOOM);
      map.setLayerZoomRange('road', unbroken ? TRACE_UNTIL_ZOOM : 0, 24);
      map.setLayoutProperty('road', 'visibility', 'visible');
    }
    if (map.getLayer('incident-lines-casing')) {
      map.setPaintProperty('incident-lines-casing', 'line-color', this.casing(road));
    }
  }

  /**
   * Incident lines are edged in the background's colour, to stand out from the road under them; on
   * the page's road, in the road's own colour, or the road would look broken wherever works lie on it.
   */
  private casing(road: string | null): ExpressionSpecification | string {
    const halo = this.theme.dark() ? '#1d1d1f' : '#ffffff';
    if (road === null) {
      return halo;
    }
    const color = this.theme.dark() ? ROAD_COLORS.dark : ROAD_COLORS.light;
    return ['case', ['==', ['get', 'road'], road], color, halo];
  }

  private applyVisibility(visible: Record<Layer, boolean>): void {
    const map = this.map;
    if (!map?.getLayer('incident-points')) {
      return;
    }
    const types: (string | boolean)[] = [];
    if (!visible.incidents) {
      types.push(...Object.keys(TYPE_COLORS).filter((type) => type !== 'ROADWORKS'));
    }
    if (!visible.roadworks) {
      types.push('ROADWORKS');
    }
    // A closed road is news whatever closes it, here as in the page's lists (isNews): it goes with the
    // incidents, so that hiding the many roadworks does not take the one that closes a road with them.
    const shown = [
      'case',
      CLOSED,
      visible.incidents,
      ['!', ['in', ['get', 'type'], ['literal', types]]],
    ];
    for (const [layer, base] of Object.entries(INCIDENT_LAYERS)) {
      map.setFilter(layer, ['all', base, shown] as never);
    }
    map.setLayoutProperty('cameras', 'visibility', visible.cameras ? 'visible' : 'none');
  }

  /** Popup content, built as DOM nodes: feed text is never parsed as HTML. */
  private describe(kind: 'incident' | 'camera' | 'pass' | 'road', properties: object): HTMLElement {
    const props = properties as Record<string, string | number | boolean | null>;
    const root = this.element('div', 'popup');
    const road = typeof props['road'] === 'string' ? props['road'] : null;

    if (kind === 'road') {
      // Which of the lines this is: the road by its ends, and that it is one the visitor follows.
      if (typeof props['ends'] === 'string') {
        root.append(this.element('strong', '', props['ends']));
      }
      root.append(this.element('span', '', $localize`:@@map.followedRoad:Una de tus carreteras`));
    } else if (kind === 'pass') {
      // MapLibre leaves out the properties that were null.
      const pass = { ...properties } as MountainPass;
      for (const key of ['name', 'road', 'direction', 'cause'] as const) {
        pass[key] = pass[key] ?? null;
      }
      root.append(this.element('strong', '', passName(pass)));
      root.append(this.element('span', 'popup-state', passStates(pass)));
      const cause = passCause(pass.cause);
      if (cause) {
        root.append(this.element('span', '', cause));
      }
      const age = this.formats.relativeTime(pass.reportedAt, Date.now());
      root.append(this.element('span', '', $localize`:@@map.passReported:Boletín de ${age}:age:`));
    } else if (kind === 'camera') {
      const camera = {
        id: String(props['id']),
        properties: { imageAt: typeof props['imageAt'] === 'string' ? props['imageAt'] : null },
      };
      const now = Date.now();
      const image = this.element('img', 'popup-image') as HTMLImageElement;
      image.src = snapshotUrl(camera, now);
      image.alt = String(props['name']);
      image.loading = 'lazy';
      // As wide as a popup gets, from the start (live-map.scss): the room it needs is known then.
      root.classList.add('popup-pictured');
      // The name first, as in every popup: its line is the one the button that closes it shares.
      root.append(this.element('strong', '', String(props['name'])), image);
      if (camera.properties.imageAt) {
        const age = this.formats.relativeTime(camera.properties.imageAt, now);
        root.append(
          this.element(
            'span',
            oldSnapshot(camera, now) ? 'popup-old' : '',
            $localize`:@@map.cameraAge:Imagen de ${age}:age:`,
          ),
        );
      }
    } else {
      const type = INCIDENT_TYPES[props['type'] as IncidentType];
      root.append(this.element('strong', '', incidentDetail(String(props['detail'])) ?? type.one));
      // The same test as closesRoad: a popup is given the properties alone, as the map keeps them.
      const upcoming = props['upcoming'] === true;
      if (props['trafficImpact'] === 'impossible' && props['junction'] !== true) {
        root.append(this.element('span', 'popup-state', upcoming ? CLOSURE_PLANNED : ROAD_CLOSED));
      }
      const facts = [
        directionLabel(props['direction'] as string | null),
        typeof props['validFrom'] !== 'string'
          ? null
          : upcoming
            ? $localize`:@@map.starts:Empieza el ${this.formats.dateTime(props['validFrom'])}:time:`
            : $localize`:@@map.since:Desde ${this.formats.dateTime(props['validFrom'])}:time:`,
        props['position'] === 'ESTIMATED'
          ? $localize`:@@map.estimated:Ubicada según su punto kilométrico`
          : null,
      ].filter((fact) => fact !== null);
      for (const fact of facts) {
        root.append(this.element('span', '', fact));
      }
    }

    if (road) {
      const line = this.element('span', 'popup-road');
      line.append(this.element('span', `road-badge ${roadNetwork(road)}`, road));
      const km = this.formats.place({
        kmFrom: (props['km'] ?? props['kmFrom'] ?? null) as number | null,
        kmTo: (props['kmTo'] ?? null) as number | null,
        junction: props['junction'] === true,
      });
      if (km) {
        line.append(this.element('span', '', km));
      }
      root.append(line);
      // On the road's own page, a link to it would lead nowhere.
      if (road !== this.road()) {
        root.append(this.roadLink(road));
      }
    }
    return root;
  }

  private roadLink(road: string): HTMLElement {
    const path = '/' + pagePath('road', this.lang, roadSlug(road));
    const link = this.element(
      'a',
      'popup-link',
      $localize`:@@map.openRoad:Ver la carretera`,
    ) as HTMLAnchorElement;
    link.href = new URL(path.slice(1), this.document.baseURI).href;
    link.addEventListener('click', (event) => {
      event.preventDefault();
      this.popup?.remove();
      void this.router.navigateByUrl(path);
    });
    return link;
  }

  private element(tag: string, className: string, text?: string): HTMLElement {
    const element = this.document.createElement(tag);
    if (className) {
      element.className = className;
    }
    if (text !== undefined) {
      element.textContent = text;
    }
    return element;
  }
}

/**
 * The feed gives a stretch as a straight line between its first and last kilometre points. Short
 * ones are close enough to the road; long ones would cut across hills, so they are drawn as their two
 * ends instead, until the kilometre index can trace the road itself.
 */
export function drawable(geometry: Geometry | null): Geometry[] {
  if (geometry === null) {
    return [];
  }
  if (geometry.type !== 'LineString') {
    return [geometry];
  }
  const [start, end] = [geometry.coordinates[0], geometry.coordinates.at(-1)!];
  // A line with points in between already follows the road (traced by the API).
  if (geometry.coordinates.length > 2 || distanceKm(start, end) <= MAX_STRAIGHT_KM) {
    return [geometry];
  }
  return [
    { type: 'Point', coordinates: start },
    { type: 'Point', coordinates: end },
  ];
}

/**
 * What is drawn of a closed road besides its stretch: a point in the middle of it, where the sign
 * goes. The stretch is drawn from the same end whichever way its record runs: the feed gives a road
 * closed both ways as two records, one the reverse of the other, and their dashes have to fall on
 * each other, or those of one would fill the gaps of the other.
 */
export function closedMarks(geometries: Geometry[]): Geometry[] {
  return geometries.flatMap((geometry): Geometry[] => {
    if (geometry.type !== 'LineString') {
      return [geometry];
    }
    const [start, end] = [geometry.coordinates[0], geometry.coordinates.at(-1)!];
    const forward = start[0] < end[0] || (start[0] === end[0] && start[1] <= end[1]);
    const coordinates = forward ? geometry.coordinates : [...geometry.coordinates].reverse();
    return [
      { type: 'LineString', coordinates },
      { type: 'Point', coordinates: halfway(coordinates) },
    ];
  });
}

/** The point half the line's length along it. */
function halfway(line: number[][]): number[] {
  const lengths = line.slice(1).map((position, index) => distanceKm(line[index], position));
  let left = lengths.reduce((sum, length) => sum + length, 0) / 2;
  for (const [index, length] of lengths.entries()) {
    if (left <= length || index === lengths.length - 1) {
      const share = length === 0 ? 0 : Math.min(left / length, 1);
      const [from, to] = [line[index], line[index + 1]];
      return [from[0] + (to[0] - from[0]) * share, from[1] + (to[1] - from[1]) * share];
    }
    left -= length;
  }
  return line[0];
}

/** Longest stretch still drawn as a straight line. */
const MAX_STRAIGHT_KM = 3;

function distanceKm([lon1, lat1]: number[], [lon2, lat2]: number[]): number {
  const radians = Math.PI / 180;
  const x = (lon2 - lon1) * radians * Math.cos(((lat1 + lat2) / 2) * radians);
  const y = (lat2 - lat1) * radians;
  return Math.hypot(x, y) * 6371;
}

function positionsOf(geometry: { type: string; coordinates: unknown }): number[][] {
  return (geometry.type === 'Point' ? [geometry.coordinates] : geometry.coordinates) as number[][];
}

function bounds(positions: number[][]): LngLatBoundsLike {
  let [minLon, minLat, maxLon, maxLat] = [180, 90, -180, -90];
  for (const [lon, lat] of positions) {
    minLon = Math.min(minLon, lon);
    minLat = Math.min(minLat, lat);
    maxLon = Math.max(maxLon, lon);
    maxLat = Math.max(maxLat, lat);
  }
  return [
    [minLon, minLat],
    [maxLon, maxLat],
  ];
}
