import type { Map as MapLibreMap } from 'maplibre-gl';

/** How long the map's credits stay open after it loads. */
export const ATTRIBUTION_OPEN_MS = 5000;

/**
 * Folds the map's credits into their (i) button five seconds after the map loads, or at the first
 * touch, drag or zoom, whichever comes first. The OpenStreetMap Foundation's attribution guidelines
 * (1.5.2, interactive maps) ask for credits visible when a map loads and allow folding them in just
 * these ways, as long as the (i) button opens them again. MapLibre's compact credits fold only on a
 * drag, and stay open over the map otherwise.
 */
export function foldAttributionSoon(map: MapLibreMap): void {
  const fold = () => {
    clearTimeout(timer);
    for (const event of ['click', 'dragstart', 'zoomstart'] as const) {
      map.off(event, fold);
    }
    map
      .getContainer()
      .querySelector('.maplibregl-ctrl-attrib.maplibregl-compact')
      ?.classList.remove('maplibregl-compact-show');
  };
  const timer = setTimeout(fold, ATTRIBUTION_OPEN_MS);
  for (const event of ['click', 'dragstart', 'zoomstart'] as const) {
    map.on(event, fold);
  }
}
