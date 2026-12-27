import type { FilterSpecification, Map as MapLibreMap } from 'maplibre-gl';

/**
 * The dashed limits a page draws on its map: the circle of what is near the visitor, and the outline
 * of a province. They say where the page looks, no more, so they are thin.
 */
export type Limit = 'here-radius' | 'area-limit';

const LIMITS: Limit[] = ['here-radius', 'area-limit'];

/**
 * A limit over the aerial photo: white over a dark edge, as the names are there. In the road's blue,
 * a line this thin was lost on woods and roofs.
 */
const OVER_PHOTO = { color: '#ffffff', width: 2 };

/**
 * A limit's layer and, under it, the layer of the edge it is given over the photo, hidden until then.
 * Its colour and width come with the ground (`paintLimits`).
 */
export function addLimit(
  map: MapLibreMap,
  id: Limit,
  source: string,
  filter?: FilterSpecification,
): void {
  const of = filter ? { filter } : {};
  map.addLayer({
    id: `${id}-edge`,
    type: 'line',
    source,
    ...of,
    layout: { visibility: 'none' },
    // Wider than the line and soft at the sides: a shade for it, not a second line.
    paint: { 'line-color': '#000000', 'line-opacity': 0.55, 'line-width': 6, 'line-blur': 3 },
  });
  map.addLayer({ id, type: 'line', source, ...of, paint: { 'line-dasharray': [3, 2] } });
}

/**
 * Paints the limits for the ground they lie on: in `color`, the road's, on the base map; white and
 * edged over the photo. A limit the map does not have yet is left alone.
 */
export function paintLimits(map: MapLibreMap, color: string, photo: boolean): void {
  for (const id of LIMITS) {
    if (!map.getLayer(id)) {
      continue;
    }
    map.setPaintProperty(id, 'line-color', photo ? OVER_PHOTO.color : color);
    map.setPaintProperty(id, 'line-width', photo ? OVER_PHOTO.width : 1.5);
    map.setLayoutProperty(`${id}-edge`, 'visibility', photo ? 'visible' : 'none');
  }
}
