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
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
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
  MultiLineStringGeometry,
  Road,
  RoadOutlines,
} from '../api/models';
import { Api } from '../api/api';
import { outlines as roadOutlines } from '../api/fn/roads/outlines';
import { Formats } from '../core/format';
import { LonLat, circle } from '../core/geo';
import { INCIDENT_TYPES, IncidentType, directionLabel, incidentDetail } from '../core/incidents';
import { currentLang, pagePath } from '../core/locale';
import { roadEnds } from '../core/road-finder';
import { parseRoadCode, roadCodeSpellings, roadNetwork, roadSlug } from '../core/road-code';
import { Theme } from '../core/theme';
import { Icon } from '../shared/icon';
import { distanceInPixels } from './pointing';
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

const ESTIMATED = ['==', ['get', 'position'], 'ESTIMATED'];

/**
 * The base map's road names, each with its code as `ref`, written the way Bidean writes them (AP-68,
 * BI-631, N-634): the tiles themselves can draw a road, and tell which one is under a finger.
 */
const ROAD_NAMES = { source: 'openmaptiles', 'source-layer': 'transportation_name' } as const;

/** The theme's primary colour, light and dark: a road picked out, not an incident. */
const ROAD_COLORS = { light: '#005cbb', dark: '#abc7ff' };

/**
 * Below their most detailed zoom, the base map's tiles leave pieces of a road out: stretches of a long
 * one, and minor roads altogether. Until then the road is also drawn through its kilometre points,
 * when Bidean knows them; from then on the tiles have it whole, and the rough trace would stray from it.
 */
const TRACE_UNTIL_ZOOM = 14;

/**
 * How wide, in pixels, the invisible lines a pointer hits are. Zoomed out, roads crowd together and a
 * narrower target keeps the one under the pointer apart from its neighbours.
 */
const TARGET_WIDTH: ExpressionSpecification = [
  'interpolate',
  ['linear'],
  ['zoom'],
  7,
  8,
  10,
  12,
  13,
  16,
];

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

/**
 * What each incident layer draws, before the visitor's toggles. Positions estimated from the kilometre
 * index are drawn apart, hollow or dashed, so they never pass for a published position.
 */
const INCIDENT_LAYERS: Record<string, unknown[]> = {
  'incident-lines-casing': ['==', ['geometry-type'], 'LineString'],
  'incident-lines': ['all', ['==', ['geometry-type'], 'LineString'], ['!', ESTIMATED]],
  'incident-lines-estimated': ['all', ['==', ['geometry-type'], 'LineString'], ESTIMATED],
  'incident-points': ['==', ['geometry-type'], 'Point'],
};

/** Each map's legend panel gets its own id, for its toggle to point at. */
let legends = 0;

/**
 * Live incidents and cameras on a MapLibre map with OpenFreeMap tiles (no API key, no tracking).
 * MapLibre needs a browser, so the map is created after the first render and only there; the server
 * renders an empty frame of the same size.
 */
@Component({
  selector: 'bd-live-map',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './live-map.html',
  styleUrl: './live-map.scss',
})
export class LiveMap {
  readonly incidents = input<FeatureCollectionIncidentProperties | null>(null);
  readonly cameras = input<FeatureCollectionCameraProperties | null>(null);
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
  /** That road through its kilometre points, drawn when zoomed out. */
  readonly trace = input<MultiLineStringGeometry | null>(null);
  /** The road catalogue: roads in it can be pointed at on the map, and opened. */
  readonly roads = input<readonly Road[]>([]);
  /** An incident to go to, with its popup open: the one a road's page shows in place. */
  readonly focus = input<string | null>(null);
  /** The visitor, and how far around them the page looks: a dot in a dashed circle. */
  readonly here = input<{ at: LonLat; radius: number } | null>(null);
  readonly label = input.required<string>();

  private readonly container = viewChild.required<ElementRef<HTMLElement>>('container');
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly api = inject(Api);
  private readonly theme = inject(Theme);
  private readonly lang = currentLang();
  private readonly formats = new Formats(this.lang);

  private map?: MapLibreMap;
  private popup?: Popup;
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
  /** The kinds of incident on the map now, as the layer toggles leave it, most serious first. */
  protected readonly legendTypes = computed(() => {
    const visible = this.visible();
    const types = new Set<IncidentType>();
    for (const feature of this.incidents()?.features ?? []) {
      const type = feature.properties.type;
      const shown = type === 'ROADWORKS' ? visible.roadworks : visible.incidents;
      if (shown && drawable(feature.geometry).length > 0) {
        types.add(type);
      }
    }
    return [...types]
      .sort((a, b) => INCIDENT_TYPES[a].rank - INCIDENT_TYPES[b].rank)
      .map((type) => ({ type, color: TYPE_COLORS[type], label: INCIDENT_TYPES[type].many }));
  });
  protected readonly legendCameras = computed(
    () =>
      this.visible().cameras &&
      (this.cameras()?.features ?? []).some((feature) => feature.geometry !== null),
  );
  /** The map's own colours, for the legend to draw its marks with. */
  protected readonly palette = computed(() => {
    const dark = this.theme.dark();
    return {
      halo: dark ? '#1d1d1f' : '#ffffff',
      camera: dark ? '#b0bec5' : '#37474f',
      road: dark ? ROAD_COLORS.dark : ROAD_COLORS.light,
    };
  });

  /** The road under the mouse, and the one whose popup is open. */
  private readonly hovered = signal<string | null>(null);
  private readonly picked = signal<string | null>(null);
  private readonly drawn = computed(() => this.hovered() ?? this.picked() ?? this.road());
  /**
   * Every road drawn through its kilometre points, fetched once for a map with a catalogue: what the
   * pointer finds roads with at any zoom, and how a road under it is drawn whole.
   */
  private readonly outlines = signal<RoadOutlines | null>(null);
  private outlinesRequested = false;
  private readonly outlinesByCode = computed(
    () =>
      new Map(
        (this.outlines()?.features ?? []).map((feature) => [feature.id, feature.geometry] as const),
      ),
  );
  /** The trace of the road drawn, if it has one. */
  private readonly drawnTrace = computed(() => {
    const drawn = this.drawn();
    if (drawn === null) {
      return null;
    }
    return drawn === this.road() ? this.trace() : (this.outlinesByCode().get(drawn) ?? null);
  });
  private readonly roadsByCode = computed(
    () => new Map(this.roads().map((road) => [road.code, road])),
  );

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
      const drawn = this.drawn();
      const trace = this.drawnTrace();
      if (this.ready()) {
        this.applyRoads(drawn, trace);
      }
    });

    effect(() => {
      const here = this.here();
      if (this.ready()) {
        this.applyHere(here);
      }
    });

    effect(() => {
      const pickable = this.roads().length > 0;
      if (this.ready()) {
        for (const layer of ['road-targets', 'road-outline-targets']) {
          this.map?.setLayoutProperty(layer, 'visibility', pickable ? 'visible' : 'none');
        }
        if (pickable) {
          void this.loadOutlines();
        }
      }
    });

    effect(() => {
      const outlines = this.outlines();
      if (this.ready()) {
        this.map
          ?.getSource<GeoJSONSource>('road-outlines')
          ?.setData(outlines ?? { type: 'FeatureCollection', features: [] });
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
  }

  protected toggle(layer: Layer): void {
    this.visible.update((visible) => ({ ...visible, [layer]: !visible[layer] }));
  }

  private async create(): Promise<void> {
    this.loadStylesheet();
    const maplibre = await import('maplibre-gl');
    if (this.destroyed) {
      return;
    }
    maplibre.setWorkerUrl(new URL('maplibre/maplibre-gl-worker.mjs', this.document.baseURI).href);

    this.style = this.theme.dark() ? STYLES.dark : STYLES.light;
    const map = new maplibre.Map({
      container: this.container().nativeElement,
      style: this.style,
      bounds: REGION,
      fitBoundsOptions: { padding: 16 },
      attributionControl: { compact: true },
      // On touch screens one finger scrolls the page; two move the map.
      cooperativeGestures: globalThis.matchMedia?.('(pointer: coarse)').matches ?? false,
      dragRotate: false,
      pitchWithRotate: false,
    });
    map.addControl(new maplibre.NavigationControl({ showCompass: false }), 'top-right');
    map.touchZoomRotate.disableRotation();
    this.map = map;
    this.popup = new maplibre.Popup({ closeButton: true, maxWidth: '18rem', offset: 10 });

    // Fired for the first style and again after every theme switch, which replaces all layers.
    map.on('style.load', () => {
      this.addLayers(map);
      this.setData(this.incidents(), this.cameras());
      this.applyVisibility(this.visible());
      this.ready.set(true);
    });

    // The dark base style refers to a few sprite images it does not ship; a blank one avoids warnings.
    map.setMissingStyleImageResolver((id) => {
      if (!map.hasImage(id)) {
        map.addImage(id, { width: 1, height: 1, data: new Uint8Array(4) });
      }
    });

    // What a click would open is what the pointer shows: an incident or camera first, else a road,
    // found with the same leeway.
    map.on('mousemove', (event) => {
      const feature = this.featureAt(map, event.point);
      const road = feature ? null : this.roadAt(map, event.point);
      this.hovered.set(road?.code ?? null);
      map.getCanvas().style.cursor = feature || road ? 'pointer' : '';
    });
    map.on('mouseout', () => this.hovered.set(null));
    this.popup.on('close', () => {
      this.picked.set(null);
      this.focusPopup = false;
    });

    map.on('click', (event) => {
      const feature = this.featureAt(map, event.point);
      if (feature) {
        const kind = feature.layer.id === 'cameras' ? 'camera' : 'incident';
        this.popup
          ?.setLngLat(event.lngLat)
          .setDOMContent(this.describe(kind, feature.properties))
          .addTo(map);
        return;
      }
      const road = this.roadAt(map, event.point);
      if (road) {
        // Opening the popup closes the one before, which forgets its road: pick this one after.
        this.popup?.setLngLat(event.lngLat).setDOMContent(this.describeRoad(road)).addTo(map);
        this.picked.set(road.code);
      }
    });
  }

  private async loadOutlines(): Promise<void> {
    if (this.outlinesRequested) {
      return;
    }
    this.outlinesRequested = true;
    try {
      this.outlines.set(await firstValueFrom(this.api.invoke(roadOutlines)));
    } catch {
      // Without them, roads are found and drawn from the tiles alone, as when zoomed in.
      this.outlinesRequested = false;
    }
  }

  /** The incident or camera at a point of the map. */
  private featureAt(map: MapLibreMap, point: PointLike): MapGeoJSONFeature | undefined {
    const layers = ['incident-points', 'incident-lines', 'incident-lines-estimated', 'cameras'];
    return map.queryRenderedFeatures(point, { layers: layers.filter((id) => map.getLayer(id)) })[0];
  }

  /**
   * The road of the catalogue nearest to a point of the map, within a little leeway for fingers. The
   * base map's own roads are exact; the outlines, drawn through kilometre points, also have the roads
   * the tiles do not name at this zoom. Zoomed out, several roads fall within the leeway: the nearest
   * wins, and a tile's road wins a tie, being exact.
   */
  private roadAt(map: MapLibreMap, point: { x: number; y: number }): Road | null {
    const box: [PointLike, PointLike] = [
      [point.x - 6, point.y - 6],
      [point.x + 6, point.y + 6],
    ];
    const found = (layer: string, codes: (feature: MapGeoJSONFeature) => string[]) =>
      (map.getLayer(layer) ? map.queryRenderedFeatures(box, { layers: [layer] }) : []).flatMap(
        (feature) => {
          const road = this.likeliest(map, point, codes(feature));
          return road
            ? [
                {
                  road,
                  pixels: distanceInPixels(
                    (position) => map.project(position),
                    point,
                    feature.geometry,
                  ),
                },
              ]
            : [];
        },
      );
    const nearest = [
      ...found('road-targets', (feature) => String(feature.properties['ref']).split(';')),
      ...found('road-outline-targets', (feature) => [String(feature.properties['road'])]),
    ].reduce<{ road: Road; pixels: number } | null>(
      (best, candidate) => (best && best.pixels <= candidate.pixels ? best : candidate),
      null,
    );
    return nearest?.road ?? null;
  }

  /**
   * Of the roads a line of the map carries, the one the pointer is on. A tile may name several
   * (`AP-1;AP-8` runs from Vitoria-Gasteiz to Irun): the one whose outline passes nearest is meant.
   */
  private likeliest(
    map: MapLibreMap,
    point: { x: number; y: number },
    codes: string[],
  ): Road | null {
    const roads = codes
      .map((code) => this.roadsByCode().get(parseRoadCode(code) ?? ''))
      .filter((road) => road !== undefined);
    if (roads.length < 2) {
      return roads[0] ?? null;
    }
    const away = (road: Road) => {
      const outline = this.outlinesByCode().get(road.code);
      return outline
        ? distanceInPixels((position) => map.project(position), point, outline)
        : Infinity;
    };
    return roads.reduce((best, road) => (away(road) < away(best) ? road : best));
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
    const layers = map.getStyle().layers;
    let lastRoad = -1;
    layers.forEach((layer, index) => {
      if ('source-layer' in layer && layer['source-layer'] === 'transportation') {
        lastRoad = index;
      }
    });
    const labels = layers[lastRoad + 1]?.id;
    const road: Pick<LineLayerSpecification, 'layout' | 'paint'> = {
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        // Opaque: where the trace and the tiles overlap, a translucent road would look darker.
        'line-color': this.theme.dark() ? ROAD_COLORS.dark : ROAD_COLORS.light,
        'line-width': ['interpolate', ['linear'], ['zoom'], 6, 4, 10, 7, 14, 14],
      },
    };
    map.addSource('road-trace', { type: 'geojson', data: empty });
    map.addLayer(
      { id: 'road-trace', type: 'line', source: 'road-trace', maxzoom: TRACE_UNTIL_ZOOM, ...road },
      labels,
    );
    map.addLayer(
      { id: 'road', type: 'line', ...ROAD_NAMES, filter: roadFilter(null), ...road },
      labels,
    );
    // Invisible and wide: what a pointer or a finger hits when it points at a road. Only where there is
    // a catalogue to open roads from.
    const targets = {
      layout: { visibility: this.roads().length > 0 ? ('visible' as const) : ('none' as const) },
      paint: { 'line-color': halo, 'line-opacity': 0, 'line-width': TARGET_WIDTH },
    };
    map.addSource('road-outlines', {
      type: 'geojson',
      data: this.outlines() ?? empty,
    });
    map.addLayer(
      { id: 'road-outline-targets', type: 'line', source: 'road-outlines', ...targets },
      labels,
    );
    map.addLayer(
      { id: 'road-targets', type: 'line', ...ROAD_NAMES, filter: ['has', 'ref'], ...targets },
      labels,
    );
    this.applyRoads(this.drawn(), this.drawnTrace());

    const here = this.theme.dark() ? ROAD_COLORS.dark : ROAD_COLORS.light;
    map.addSource('here', { type: 'geojson', data: empty });
    map.addLayer({
      id: 'here-radius',
      type: 'line',
      source: 'here',
      filter: ['==', ['geometry-type'], 'LineString'],
      paint: { 'line-color': here, 'line-width': 1.5, 'line-dasharray': [3, 2] },
    });

    map.addLayer({
      id: 'cameras',
      type: 'circle',
      source: 'cameras',
      // Across the whole region cameras would be noise; on a road's map they are the point.
      minzoom: this.fit() === 'features' ? 0 : 8,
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
      filter: ['==', ['geometry-type'], 'LineString'],
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: {
        'line-color': this.casing(this.drawn()),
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
      },
    });
    map.addLayer({
      id: 'incident-lines-estimated',
      type: 'line',
      source: 'incidents',
      filter: INCIDENT_LAYERS['incident-lines-estimated'] as never,
      layout: { 'line-join': 'round' },
      paint: {
        'line-color': color,
        'line-width': ['interpolate', ['linear'], ['zoom'], 7, 3, 14, 7],
        'line-dasharray': [1.2, 1],
      },
    });
    map.addLayer({
      id: 'incident-points',
      type: 'circle',
      source: 'incidents',
      filter: ['==', ['geometry-type'], 'Point'],
      layout: { 'circle-sort-key': ['-', 10, ['get', 'rank']] },
      paint: {
        'circle-radius': ['interpolate', ['linear'], ['zoom'], 7, 5, 14, 10],
        // An estimated position is a ring in the type's colour; a published one is filled.
        'circle-color': ['case', ESTIMATED, halo, color] as never,
        'circle-stroke-color': ['case', ESTIMATED, color, halo] as never,
        'circle-stroke-width': ['case', ESTIMATED, 3, 2] as never,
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

  private setData(
    incidents: FeatureCollectionIncidentProperties | null,
    cameras: FeatureCollectionCameraProperties | null,
  ): void {
    const map = this.map;
    if (!map?.getSource('incidents')) {
      return;
    }
    const incidentFeatures = (incidents?.features ?? []).flatMap((feature) =>
      drawable(feature.geometry).map((geometry) => ({
        type: 'Feature' as const,
        geometry,
        properties: {
          ...feature.properties,
          id: feature.id,
          rank: INCIDENT_TYPES[feature.properties.type].rank,
        },
      })),
    );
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
    map.fitBounds(bounds(positions), { padding: 80, maxZoom: 13, duration: 600 });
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

  /** Draws one road, with its trace when it has one. */
  private applyRoads(drawn: string | null, trace: MultiLineStringGeometry | null): void {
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
    map.setFilter('road', roadFilter(drawn));
    if (map.getLayer('incident-lines-casing')) {
      map.setPaintProperty('incident-lines-casing', 'line-color', this.casing(drawn));
    }
  }

  /**
   * Incident lines are edged in the background's colour, to stand out from the road under them; on
   * the road drawn, in the road's own colour, or the road would look broken wherever works lie on it.
   */
  private casing(drawn: string | null): ExpressionSpecification | string {
    const halo = this.theme.dark() ? '#1d1d1f' : '#ffffff';
    if (drawn === null) {
      return halo;
    }
    const road = this.theme.dark() ? ROAD_COLORS.dark : ROAD_COLORS.light;
    return ['case', ['==', ['get', 'road'], drawn], road, halo];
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
    const hidden = ['!', ['in', ['get', 'type'], ['literal', types]]];
    for (const [layer, base] of Object.entries(INCIDENT_LAYERS)) {
      map.setFilter(layer, ['all', base, hidden] as never);
    }
    map.setLayoutProperty('cameras', 'visibility', visible.cameras ? 'visible' : 'none');
  }

  /** Popup content, built as DOM nodes: feed text is never parsed as HTML. */
  private describe(kind: 'incident' | 'camera', properties: object): HTMLElement {
    const props = properties as Record<string, string | number | boolean | null>;
    const root = this.element('div', 'popup');
    const road = typeof props['road'] === 'string' ? props['road'] : null;

    if (kind === 'camera') {
      const image = this.element('img', 'popup-image') as HTMLImageElement;
      image.src = `/api/v1/cameras/${encodeURIComponent(String(props['id']))}/image`;
      image.alt = String(props['name']);
      image.loading = 'lazy';
      root.append(image, this.element('strong', '', String(props['name'])));
    } else {
      const type = INCIDENT_TYPES[props['type'] as IncidentType];
      root.append(this.element('strong', '', incidentDetail(String(props['detail'])) ?? type.one));
      const facts = [
        directionLabel(props['direction'] as string | null),
        typeof props['validFrom'] === 'string'
          ? $localize`:@@map.since:Desde ${this.formats.dateTime(props['validFrom'])}:time:`
          : null,
        props['position'] === 'ESTIMATED'
          ? $localize`:@@map.estimated:Posición aproximada, por su kilómetro`
          : null,
      ].filter((fact) => fact !== null);
      for (const fact of facts) {
        root.append(this.element('span', '', fact));
      }
    }

    if (road) {
      const line = this.element('span', 'popup-road');
      line.append(this.element('span', `road-badge ${roadNetwork(road)}`, road));
      const km = this.formats.kmRange(
        (props['km'] ?? props['kmFrom'] ?? null) as number | null,
        (props['kmTo'] ?? null) as number | null,
      );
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

  /** A road pointed at on the map: how it is now, and the way to its page. */
  private describeRoad(road: Road): HTMLElement {
    const root = this.element('div', 'popup');
    const line = this.element('span', 'popup-road');
    line.append(this.element('span', `road-badge ${roadNetwork(road.code)}`, road.code));
    const ends = roadEnds(road);
    if (ends) {
      line.append(this.element('span', 'popup-ends', ends));
    }
    root.append(line);
    const count = road.activeIncidents;
    root.append(
      this.element(
        'span',
        '',
        count === 0
          ? $localize`:@@map.road.none:Sin incidencias en vigor`
          : count === 1
            ? $localize`:@@map.road.one:1 incidencia en vigor`
            : $localize`:@@map.road.many:${count}:count: incidencias en vigor`,
      ),
      this.roadLink(road.code),
    );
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
