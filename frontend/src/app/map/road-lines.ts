import type {
  ExpressionSpecification,
  FilterSpecification,
  LineLayerSpecification,
  Map as MapLibreMap,
} from 'maplibre-gl';

/**
 * The lines a map draws roads with, the lowest first: the rest of a drive, the roads the visitor
 * follows and the one of them that is pointed at, and the road a page is about, through its
 * kilometre points or as the base map's tiles have it.
 */
export type RoadLine = 'rest' | 'followed' | 'followed-pointed' | 'road-trace' | 'road';

const ROAD_LINES: RoadLine[] = ['rest', 'followed', 'followed-pointed', 'road-trace', 'road'];

/**
 * How wide each is at zooms 6, 10 and 14. The visitor's own roads are thinner than the road a page
 * is about: they are several, and the incidents on them are what the map is for. The rest of a
 * drive is thinner still.
 */
const WIDTHS: Record<RoadLine, [number, number, number]> = {
  rest: [1.5, 2.5, 4],
  followed: [2.5, 4.5, 9],
  'followed-pointed': [5, 8, 14],
  'road-trace': [4, 7, 14],
  road: [4, 7, 14],
};

/**
 * The edge a road's line is given over the aerial photo: a dark rim at each side of it, as the names
 * have there. A line of one colour, whichever, is lost on some ground of a photo, pale fields or dark
 * woods; beside its own rim it is not. The rim lies outside the line but for what it reaches under it,
 * so that a line let through from close in is not darkened by it.
 */
const EDGE = { color: '#000000', opacity: 0.6, width: 2.5, blur: 1, under: 1 };

/** Zooms between which a line over the photo lets the road show through, and what is left of it. */
const FADE = { from: 13, to: 16, left: 0.3 };

/** Whether each map's lines have their edges shown: over the photo. */
const edged = new WeakMap<MapLibreMap, boolean>();

/** What a road's line is drawn from. */
type From = Pick<LineLayerSpecification, 'source'> &
  Partial<Pick<LineLayerSpecification, 'source-layer' | 'filter' | 'maxzoom'>>;

/**
 * A road's line and, under it, the layer of the edge it is given over the photo, hidden until then.
 * Its colour comes with the ground (`paintRoadLines`).
 */
export function addRoadLine(
  map: MapLibreMap,
  id: RoadLine,
  from: From,
  before: string | undefined,
  dashed = false,
): void {
  map.addLayer(
    {
      id: `${id}-edge`,
      type: 'line',
      ...from,
      layout: { 'line-join': 'round', visibility: 'none' },
      paint: {
        'line-color': EDGE.color,
        'line-opacity': EDGE.opacity,
        'line-width': EDGE.width,
        'line-blur': EDGE.blur,
        'line-gap-width': byZoom(WIDTHS[id], -2 * EDGE.under),
      },
    },
    before,
  );
  map.addLayer(
    {
      id,
      type: 'line',
      ...from,
      // Cut square when dashed: rounded, the ends of the dashes would close the gaps between them.
      layout: { 'line-cap': dashed ? 'butt' : 'round', 'line-join': 'round' },
      paint: {
        'line-width': byZoom(WIDTHS[id]),
        ...(dashed ? { 'line-dasharray': [2, 2] } : {}),
      },
    },
    before,
  );
}

/**
 * Paints the roads' lines for the ground they lie on: in `color`, and over the photo with their
 * edges. A line the map does not have yet is left alone.
 */
export function paintRoadLines(map: MapLibreMap, color: string, photo: boolean): void {
  edged.set(map, photo);
  for (const id of ROAD_LINES) {
    if (!map.getLayer(id)) {
      continue;
    }
    map.setPaintProperty(id, 'line-color', color);
    showEdge(map, id, map.getLayoutProperty(id, 'visibility') !== 'none');
  }
}

/**
 * How solid a line is drawn, and its edge with it. One that `fades` lets the road show through from
 * the zoom at which the photo has it as wide as the line: looked at that close, the road is what the
 * photo was asked for.
 */
export function setRoadLineOpacity(
  map: MapLibreMap,
  id: RoadLine,
  solid: number,
  fades: boolean,
): void {
  const opacity = (at: number): ExpressionSpecification | number =>
    fades ? ['interpolate', ['linear'], ['zoom'], FADE.from, at, FADE.to, at * FADE.left] : at;
  map.setPaintProperty(id, 'line-opacity', opacity(solid));
  map.setPaintProperty(`${id}-edge`, 'line-opacity', opacity(solid * EDGE.opacity));
}

/** Which of its source's features a line draws: its edge draws the same. */
export function setRoadLineFilter(
  map: MapLibreMap,
  id: RoadLine,
  filter: FilterSpecification,
): void {
  map.setFilter(id, filter);
  map.setFilter(`${id}-edge`, filter);
}

/** Between which zooms a line is drawn: its edge with it. */
export function setRoadLineZoomRange(
  map: MapLibreMap,
  id: RoadLine,
  from: number,
  to: number,
): void {
  map.setLayerZoomRange(id, from, to);
  map.setLayerZoomRange(`${id}-edge`, from, to);
}

/** Draws a line or not; its edge only with it, and only over the photo. */
export function showRoadLine(map: MapLibreMap, id: RoadLine, shown: boolean): void {
  map.setLayoutProperty(id, 'visibility', shown ? 'visible' : 'none');
  showEdge(map, id, shown);
}

function showEdge(map: MapLibreMap, id: RoadLine, lineShown: boolean): void {
  map.setLayoutProperty(
    `${id}-edge`,
    'visibility',
    lineShown && edged.get(map) ? 'visible' : 'none',
  );
}

function byZoom([far, mid, near]: [number, number, number], more = 0): ExpressionSpecification {
  const width = (at: number) => Math.max(0, at + more);
  return ['interpolate', ['linear'], ['zoom'], 6, width(far), 10, width(mid), 14, width(near)];
}
