import type { Map as MapLibreMap } from 'maplibre-gl';

/** A region's boundary: GeoJSON's MultiPolygon. */
export interface Region {
  type: 'MultiPolygon';
  coordinates: number[][][][];
}

/** Loaded with the map's library, so that the pages' own code does not carry its 50 KB. */
export async function loadEuskadi(): Promise<Region> {
  return (await import('./euskadi')).EUSKADI;
}

/** The whole world, clockwise, as far north and south as the map shows. */
const WORLD = [
  [-180, -85],
  [-180, 85],
  [180, 85],
  [180, -85],
  [-180, -85],
];

/**
 * Twice the signed area of a ring (shoelace): positive when it runs clockwise, x east and y north.
 * MapLibre tells exteriors from holes by their winding, so it has to be right.
 */
function clockwiseArea(ring: number[][]): number {
  let sum = 0;
  for (let i = 1; i < ring.length; i++) {
    sum += (ring[i][0] - ring[i - 1][0]) * (ring[i][1] + ring[i - 1][1]);
  }
  return sum;
}

function wound(ring: number[][], clockwise: boolean): number[][] {
  return clockwiseArea(ring) > 0 === clockwise ? ring : [...ring].reverse();
}

/**
 * Everything but the region: the world with the region's pieces cut out, and its enclaves (Treviño,
 * Villaverde de Trucíos), which belong outside, filled back in. Exteriors clockwise, holes not.
 */
export function outside(region: Region): Region {
  return {
    type: 'MultiPolygon',
    coordinates: [
      [wound(WORLD, true), ...region.coordinates.map((polygon) => wound(polygon[0], false))],
      ...region.coordinates.flatMap((polygon) =>
        polygon.slice(1).map((enclave) => [wound(enclave, true)]),
      ),
    ],
  };
}

/**
 * The layer above the base map's roads, bridges included, and under its labels: where Bidean's own
 * road and region layers go, for town and road names to stay readable on top.
 */
export function labelsOver(map: MapLibreMap): string | undefined {
  const layers = map.getStyle().layers;
  let lastRoad = -1;
  layers.forEach((layer, index) => {
    if ('source-layer' in layer && layer['source-layer'] === 'transportation') {
      lastRoad = index;
    }
  });
  return layers[lastRoad + 1]?.id;
}

/**
 * Dims what lies outside the region, which no feed of Bidean's covers (no incident there is no news
 * of none), and outlines it: under the base map's labels, for its neighbours' names to stay a guide.
 * `before` is the first of those labels, found before anything of Bidean's went into the style: once
 * a layer of its own lies there, the base map's roads are followed by that layer.
 */
export function addRegion(
  map: MapLibreMap,
  region: Region,
  dark: boolean,
  before = labelsOver(map),
): void {
  map.addSource('region', {
    type: 'geojson',
    data: {
      type: 'FeatureCollection',
      features: [
        { type: 'Feature', properties: { part: 'outside' }, geometry: outside(region) },
        { type: 'Feature', properties: { part: 'region' }, geometry: region },
      ],
    },
  });
  map.addLayer(
    {
      id: 'region-outside',
      type: 'fill',
      source: 'region',
      filter: ['==', ['get', 'part'], 'outside'],
    },
    before,
  );
  map.addLayer(
    {
      id: 'region-border',
      type: 'line',
      source: 'region',
      filter: ['==', ['get', 'part'], 'region'],
      layout: { 'line-join': 'round' },
      paint: {
        'line-opacity': 0.55,
        'line-width': ['interpolate', ['linear'], ['zoom'], 7, 1, 12, 2],
      },
    },
    before,
  );
  shadeRegion(map, dark);
}

/**
 * Paints the region's shade and outline for the ground they lie on: pale, or dark. An aerial photo is
 * dark ground whatever the theme: the pale map's light veil is lost on woods and fields.
 */
export function shadeRegion(map: MapLibreMap, dark: boolean): void {
  if (!map.getLayer('region-outside')) {
    return;
  }
  map.setPaintProperty('region-outside', 'fill-color', dark ? '#000000' : '#5f6368');
  map.setPaintProperty('region-outside', 'fill-opacity', dark ? 0.45 : 0.16);
  map.setPaintProperty('region-border', 'line-color', dark ? '#abc7ff' : '#005cbb');
}
