import {
  ChangeDetectionStrategy,
  Component,
  DOCUMENT,
  DestroyRef,
  ElementRef,
  afterNextRender,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { Router } from '@angular/router';
import type {
  GeoJSONSource,
  LngLatBoundsLike,
  Map as MapLibreMap,
  MapGeoJSONFeature,
  Popup,
} from 'maplibre-gl';
import {
  FeatureCollectionCameraProperties,
  FeatureCollectionIncidentProperties,
  Geometry,
} from '../api/models';
import { Formats } from '../core/format';
import { INCIDENT_TYPES, IncidentType, directionLabel, incidentDetail } from '../core/incidents';
import { currentLang, pagePath } from '../core/locale';
import { roadNetwork, roadSlug } from '../core/road-code';
import { Theme } from '../core/theme';
import { Icon } from '../shared/icon';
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
 * What each incident layer draws, before the visitor's toggles. Positions estimated from the kilometre
 * index are drawn apart, hollow or dashed, so they never pass for a published position.
 */
const INCIDENT_LAYERS: Record<string, unknown[]> = {
  'incident-lines-casing': ['==', ['geometry-type'], 'LineString'],
  'incident-lines': ['all', ['==', ['geometry-type'], 'LineString'], ['!', ESTIMATED]],
  'incident-lines-estimated': ['all', ['==', ['geometry-type'], 'LineString'], ESTIMATED],
  'incident-points': ['==', ['geometry-type'], 'Point'],
};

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
  readonly label = input.required<string>();

  private readonly container = viewChild.required<ElementRef<HTMLElement>>('container');
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly theme = inject(Theme);
  private readonly lang = currentLang();
  private readonly formats = new Formats(this.lang);

  private map?: MapLibreMap;
  private popup?: Popup;
  private style = '';
  /** Key of the last fit; undefined until the first one. */
  private fittedKey?: string | null;
  private destroyed = false;

  protected readonly ready = signal(false);
  protected readonly failed = signal(false);
  protected readonly visible = signal<Record<Layer, boolean>>({
    incidents: true,
    roadworks: true,
    cameras: true,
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

    for (const layer of [
      'incident-points',
      'incident-lines',
      'incident-lines-estimated',
      'cameras',
    ]) {
      map.on('mouseenter', layer, () => (map.getCanvas().style.cursor = 'pointer'));
      map.on('mouseleave', layer, () => (map.getCanvas().style.cursor = ''));
    }
    map.on('click', (event) => {
      const [feature] = map.queryRenderedFeatures(event.point, {
        layers: ['incident-points', 'incident-lines', 'incident-lines-estimated', 'cameras'].filter(
          (id) => map.getLayer(id),
        ),
      });
      if (feature) {
        this.popup?.setLngLat(event.lngLat).setDOMContent(this.describe(feature)).addTo(map);
      }
    });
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
        'line-color': halo,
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

    // Fit once both lists have arrived, so that a late one does not leave the map framing half the road.
    if (
      this.fit() === 'features' &&
      incidents !== null &&
      cameras !== null &&
      this.fittedKey !== this.fitKey() &&
      incidentFeatures.length + cameraFeatures.length > 0
    ) {
      this.fittedKey = this.fitKey();
      map.fitBounds(bounds([...incidentFeatures, ...cameraFeatures]), {
        padding: 40,
        maxZoom: 12,
        animate: false,
      });
    }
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
  private describe(feature: MapGeoJSONFeature): HTMLElement {
    const props = feature.properties as Record<string, string | number | boolean | null>;
    const root = this.element('div', 'popup');
    const road = typeof props['road'] === 'string' ? props['road'] : null;

    if (feature.layer.id === 'cameras') {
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
      root.append(link);
    }
    return root;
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

function bounds(
  features: { geometry: { type: string; coordinates: unknown } }[],
): LngLatBoundsLike {
  let [minLon, minLat, maxLon, maxLat] = [180, 90, -180, -90];
  for (const feature of features) {
    const positions = (
      feature.geometry.type === 'Point'
        ? [feature.geometry.coordinates]
        : feature.geometry.coordinates
    ) as number[][];
    for (const [lon, lat] of positions) {
      minLon = Math.min(minLon, lon);
      minLat = Math.min(minLat, lat);
      maxLon = Math.max(maxLon, lon);
      maxLat = Math.max(maxLat, lat);
    }
  }
  return [
    [minLon, minLat],
    [maxLon, maxLat],
  ];
}
