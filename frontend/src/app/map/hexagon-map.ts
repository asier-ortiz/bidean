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
import type { GeoJSONSource, Map as MapLibreMap, Popup } from 'maplibre-gl';
import { FeatureCollectionHexagonProperties } from '../api/models';
import { DARK_CHARTS, LIGHT_CHARTS } from '../core/chart-colors';
import { Formats } from '../core/format';
import { currentLang } from '../core/locale';
import { Theme } from '../core/theme';
import { foldAttributionSoon } from './attribution';
import { mapStrings } from './map-strings';
import { addRegion, loadEuskadi } from './region';

/** What a hexagon counts, as the charts beside it say. */
const UNIT = () => $localize`:@@history.unit.incidents:incidencias`;

const STYLES = {
  light: 'https://tiles.openfreemap.org/styles/positron',
  dark: 'https://tiles.openfreemap.org/styles/dark',
};

/**
 * Where incidents happen: hexagons 2.5 km across, coloured by how many started in each, one blue from
 * few to many. Class breaks are quantiles, so the few busiest junctions do not wash out everything else.
 */
@Component({
  selector: 'bd-hexagon-map',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="frame">
      <div #container class="map" role="region" [attr.aria-label]="label()"></div>
    </div>
    @if (breaks().length > 0) {
      <div class="scale" aria-hidden="true">
        @for (step of steps(); track $index) {
          <span class="step"
            ><span class="swatch" [style.background]="step.color"></span>{{ step.label }}</span
          >
        }
      </div>
    }
  `,
  styles: `
    :host {
      display: grid;
      gap: 0.5rem;
    }
    .frame {
      position: relative;
      height: 26rem;
      border-radius: 1rem;
      overflow: hidden;
      border: 1px solid var(--mat-sys-outline-variant);
      background: var(--mat-sys-surface-container);
    }
    .map {
      position: absolute;
      inset: 0;
    }
    .scale {
      display: flex;
      flex-wrap: wrap;
      gap: 0.25rem 0.75rem;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-label-medium);
    }
    .step {
      display: inline-flex;
      align-items: center;
      gap: 0.3rem;
    }
    .swatch {
      width: 0.8rem;
      height: 0.8rem;
      border-radius: 2px;
    }
  `,
})
export class HexagonMap {
  readonly hexagons = input<FeatureCollectionHexagonProperties | null>(null);
  readonly label = input.required<string>();

  private readonly container = viewChild.required<ElementRef<HTMLElement>>('container');
  private readonly document = inject(DOCUMENT);
  private readonly theme = inject(Theme);
  private map?: MapLibreMap;
  private popup?: Popup;
  private readonly formats = new Formats(currentLang());
  private style = '';
  private readonly ready = signal(false);

  private readonly ramp = computed(() =>
    (this.theme.dark() ? DARK_CHARTS : LIGHT_CHARTS).ramp.slice(1),
  );

  /** Upper bounds of each colour class, from the counts' quantiles. */
  protected readonly breaks = computed(() => {
    const counts = (this.hexagons()?.features ?? [])
      .map((feature) => feature.properties.count)
      .sort((a, b) => a - b);
    if (counts.length === 0) {
      return [];
    }
    const classes = this.ramp().length;
    const breaks = Array.from(
      { length: classes - 1 },
      (_, i) => counts[Math.floor(((i + 1) / classes) * (counts.length - 1))],
    );
    return [...new Set(breaks)];
  });

  /** The colour classes, for the legend and the fill; none until there are hexagons to colour. */
  protected readonly steps = computed(() => {
    const features = this.hexagons()?.features ?? [];
    if (features.length === 0) {
      return [];
    }
    const breaks = this.breaks();
    const ramp = this.ramp();
    const max = Math.max(...features.map((f) => f.properties.count));
    const bounds = [...breaks, max];
    return bounds.map((upper, i) => ({
      color: ramp[Math.round((i / Math.max(1, bounds.length - 1)) * (ramp.length - 1))],
      label: i === 0 ? `≤ ${upper}` : `${bounds[i - 1] + 1}–${upper}`,
    }));
  });

  constructor() {
    const destroyRef = inject(DestroyRef);
    afterNextRender(() => {
      void this.create(destroyRef);
    });
    effect(() => {
      const hexagons = this.hexagons();
      this.steps();
      if (this.ready()) {
        this.paint(hexagons);
      }
    });
    effect(() => {
      const style = this.theme.dark() ? STYLES.dark : STYLES.light;
      if (this.ready() && style !== this.style) {
        this.style = style;
        this.map?.setStyle(style, { diff: false });
      }
    });
  }

  private async create(destroyRef: DestroyRef): Promise<void> {
    const [maplibre, region] = await Promise.all([import('maplibre-gl'), loadEuskadi()]);
    if (!this.document.getElementById('maplibre-css')) {
      const link = this.document.createElement('link');
      link.id = 'maplibre-css';
      link.rel = 'stylesheet';
      link.href = 'maplibre.css';
      this.document.head.appendChild(link);
    }
    maplibre.setWorkerUrl(new URL('maplibre/maplibre-gl-worker.mjs', this.document.baseURI).href);
    this.style = this.theme.dark() ? STYLES.dark : STYLES.light;
    const map = new maplibre.Map({
      container: this.container().nativeElement,
      style: this.style,
      bounds: [
        [-3.45, 42.47],
        [-1.73, 43.46],
      ],
      fitBoundsOptions: { padding: 12 },
      attributionControl: { compact: true },
      locale: mapStrings(),
      cooperativeGestures: globalThis.matchMedia?.('(pointer: coarse)').matches ?? false,
      dragRotate: false,
    });
    map.addControl(new maplibre.NavigationControl({ showCompass: false }), 'top-right');
    map.setMissingStyleImageResolver((id) => {
      if (!map.hasImage(id)) {
        map.addImage(id, { width: 1, height: 1, data: new Uint8Array(4) });
      }
    });
    this.map = map;
    // The credits show as the map loads, then fold into their (i) button.
    map.once('load', () => foldAttributionSoon(map));
    this.popup = new maplibre.Popup({ closeButton: false, offset: 4 });
    destroyRef.onDestroy(() => {
      this.popup?.remove();
      map.remove();
    });

    map.on('style.load', () => {
      // Outside the Basque Country dimmed: the history covers its roads only.
      addRegion(map, region, this.theme.dark());
      map.addSource('hexagons', {
        type: 'geojson',
        data: { type: 'FeatureCollection', features: [] },
      });
      map.addLayer({
        id: 'hexagons',
        type: 'fill',
        source: 'hexagons',
        paint: { 'fill-opacity': 0.8 },
      });
      map.addLayer({
        id: 'hexagon-edges',
        type: 'line',
        source: 'hexagons',
        paint: { 'line-color': this.theme.dark() ? '#111318' : '#ffffff', 'line-width': 0.5 },
      });
      this.paint(this.hexagons());
      this.ready.set(true);
    });
    map.on('mousemove', 'hexagons', (event) => {
      const count = event.features?.[0]?.properties?.['count'];
      map.getCanvas().style.cursor = 'pointer';
      this.popup
        ?.setLngLat(event.lngLat)
        .setText(`${this.formats.amount(Number(count))} ${UNIT()}`)
        .addTo(map);
    });
    map.on('mouseleave', 'hexagons', () => {
      map.getCanvas().style.cursor = '';
      this.popup?.remove();
    });
  }

  private paint(hexagons: FeatureCollectionHexagonProperties | null): void {
    const map = this.map;
    if (!map?.getSource('hexagons')) {
      return;
    }
    map.getSource<GeoJSONSource>('hexagons')?.setData(
      (hexagons ?? {
        type: 'FeatureCollection',
        features: [],
      }) as never,
    );
    const steps = this.steps();
    if (steps.length === 0) {
      return;
    }
    map.setPaintProperty(
      'hexagons',
      'fill-color',
      fillColor(
        this.breaks(),
        steps.map((step) => step.color),
      ) as never,
    );
  }
}

/**
 * The hexagons' fill: a step expression over the class breaks, or a single colour when there is one
 * class (every hexagon with the same count), as a step needs at least one stop.
 */
export function fillColor(
  breaks: readonly number[],
  colors: readonly string[],
): string | unknown[] {
  if (breaks.length === 0) {
    return colors[0];
  }
  const expression: unknown[] = ['step', ['get', 'count'], colors[0]];
  breaks.forEach((upper, i) => expression.push(upper + 1, colors[i + 1] ?? colors.at(-1)));
  return expression;
}
