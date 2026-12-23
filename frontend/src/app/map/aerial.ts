import { Injectable, signal } from '@angular/core';
import type { Map as MapLibreMap, SymbolLayerSpecification } from 'maplibre-gl';

/**
 * Whether the maps show the aerial photo under their marks. One choice for the whole visit: turned on
 * in one page, the next page's map opens with it. Not kept beyond it: the photo weighs many times what
 * the base map does, and a map of what is happening on the roads opens on the lighter of the two.
 */
@Injectable({ providedIn: 'root' })
export class AerialPhoto {
  readonly shown = signal(false);

  toggle(): void {
    this.shown.update((shown) => !shown);
  }
}

/**
 * The Basque Government's orthophoto, from geoEuskadi's tile service: an OGC WMTS, asked for through
 * its RESTful address in the tiling scheme web maps share (GoogleMapsCompatible, EPSG:3857), in which
 * a tile is its matrix, row and column. It answers any website (docs/data-sources.md).
 */
export const AERIAL_TILES =
  'https://www.geo.euskadi.eus/geoeuskadi/rest/services/U11/WMTS_ORTO/MapServer/WMTS/tile/1.0.0/' +
  'U11_WMTS_ORTO/default/GoogleMapsCompatible/{z}/{y}/{x}';

/**
 * From afar, the satellite picture (Sentinel-2) of the Instituto Geográfico Nacional's own WMTS, in
 * the same tiling scheme and asked for by key and value. geoEuskadi's small scales are a dark mass of
 * woods inside a bright frame of what lies around; this one is even all over.
 */
export const SATELLITE_TILES =
  'https://www.ign.es/wmts/pnoa-ma?service=WMTS&request=GetTile&version=1.0.0&format=image/jpeg' +
  '&layer=OI.OrthoimageCoverage&style=default&tilematrixset=GoogleMapsCompatible' +
  '&TileMatrix={z}&TileRow={y}&TileCol={x}';

/**
 * From this zoom in, the photo is geoEuskadi's, and the satellite picture until then: a valley fills
 * the map, and the photo shows its roads.
 */
export const AERIAL_FROM_ZOOM = 11;

/**
 * How much further in the satellite picture stays, under the photo: a ground for the photo's tiles to
 * come in over as they load, where the base map would flash between the two.
 */
const UNDER = 0.5;

/** geoEuskadi's last tile matrix: closer in, its tiles are stretched. */
const AERIAL_MAX_ZOOM = 18;

const AERIAL = 'aerial';
const SATELLITE = 'aerial-far';

/** What a name on the map is painted with. */
type NamePaint = Pick<
  NonNullable<SymbolLayerSpecification['paint']>,
  'text-color' | 'text-halo-color' | 'text-halo-width' | 'text-halo-blur'
>;

/**
 * Names over the photo: white with a dark edge, as on any map of the kind. The base map paints them
 * for its own pale or dark ground, and over woods and roofs they were lost.
 */
const NAMES_OVER_PHOTO: Required<NamePaint> = {
  'text-color': '#ffffff',
  'text-halo-color': 'rgba(0, 0, 0, 0.8)',
  'text-halo-width': 1.5,
  'text-halo-blur': 0.5,
};

/** What each of the base map's name layers was painted with, to give it back with the map. */
const painted = new WeakMap<MapLibreMap, Map<string, NamePaint>>();

/**
 * Puts the photo in a style that has just loaded, under `before` (the first of the layers that stay
 * over it), shown or not. Hidden, its tiles are not asked for.
 */
export function addAerial(map: MapLibreMap, before: string | undefined, shown: boolean): void {
  // A new style has its own paint: nothing of the last one's is owed to it.
  painted.delete(map);
  map.addSource(SATELLITE, {
    type: 'raster',
    tiles: [SATELLITE_TILES],
    tileSize: 256,
    // A map at one zoom draws tiles of this size from the next matrix.
    maxzoom: AERIAL_FROM_ZOOM + 1,
  });
  map.addSource(AERIAL, {
    type: 'raster',
    tiles: [AERIAL_TILES],
    tileSize: 256,
    maxzoom: AERIAL_MAX_ZOOM,
  });
  map.addLayer(
    {
      id: SATELLITE,
      type: 'raster',
      source: SATELLITE,
      maxzoom: AERIAL_FROM_ZOOM + UNDER,
      layout: { visibility: 'none' },
    },
    before,
  );
  map.addLayer(
    {
      id: AERIAL,
      type: 'raster',
      source: AERIAL,
      minzoom: AERIAL_FROM_ZOOM,
      layout: { visibility: 'none' },
    },
    before,
  );
  showAerial(map, shown);
}

/** Shows the photo or the base map's own ground, and paints the names for whichever it is. */
export function showAerial(map: MapLibreMap, shown: boolean): void {
  if (!map.getLayer(AERIAL)) {
    return;
  }
  for (const layer of [SATELLITE, AERIAL]) {
    map.setLayoutProperty(layer, 'visibility', shown ? 'visible' : 'none');
  }
  const before = painted.get(map);
  if (shown && !before) {
    painted.set(
      map,
      new Map(nameLayers(map).map((id) => [id, repaint(map, id, NAMES_OVER_PHOTO)])),
    );
  } else if (!shown && before) {
    for (const [id, paint] of before) {
      repaint(map, id, paint);
    }
    painted.delete(map);
  }
}

/**
 * Paints a layer's names and tells what they were painted with. What had no paint of its own goes
 * back to having none.
 */
function repaint(map: MapLibreMap, id: string, paint: NamePaint): NamePaint {
  const before: NamePaint = {};
  for (const property of Object.keys(NAMES_OVER_PHOTO) as (keyof NamePaint)[]) {
    before[property] = map.getPaintProperty(id, property) as never;
    map.setPaintProperty(id, property, paint[property] as never);
  }
  return before;
}

/**
 * The base map's layers that write a name on the ground: of places, waters and roads. Not the road
 * shields, whose code is written inside a plate of their own, nor Bidean's own marks.
 */
function nameLayers(map: MapLibreMap): string[] {
  return map
    .getStyle()
    .layers.filter(
      (layer) =>
        layer.type === 'symbol' &&
        'source-layer' in layer &&
        layer.layout?.['text-field'] !== undefined &&
        !layer.id.includes('shield'),
    )
    .map((layer) => layer.id);
}
