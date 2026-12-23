import { TestBed } from '@angular/core/testing';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { AERIAL_FROM_ZOOM, AerialPhoto, addAerial, showAerial } from './aerial';

interface FakeLayer {
  id: string;
  type: string;
  source?: string;
  'source-layer'?: string;
  minzoom?: number;
  maxzoom?: number;
  layout?: Record<string, unknown>;
  paint?: Record<string, unknown>;
}

/** As much of a MapLibre map as the photo needs: its layers in order, and their layout and paint. */
function fakeMap(layers: FakeLayer[]) {
  const sources: Record<string, { tiles: string[]; tileSize: number; maxzoom: number }> = {};
  const layer = (id: string) => layers.find((candidate) => candidate.id === id)!;
  const map = {
    addSource: (id: string, source: (typeof sources)[string]) => (sources[id] = source),
    addLayer: (added: FakeLayer, before?: string) => {
      const at = before ? layers.findIndex((candidate) => candidate.id === before) : layers.length;
      layers.splice(at, 0, added);
    },
    getLayer: (id: string) => layers.find((candidate) => candidate.id === id),
    getStyle: () => ({ layers }),
    setLayoutProperty: (id: string, name: string, value: unknown) => {
      layer(id).layout = { ...layer(id).layout, [name]: value };
    },
    getPaintProperty: (id: string, name: string) => layer(id).paint?.[name],
    setPaintProperty: (id: string, name: string, value: unknown) => {
      const paint = { ...layer(id).paint };
      if (value === undefined) {
        delete paint[name];
      } else {
        paint[name] = value;
      }
      layer(id).paint = paint;
    },
  };
  return { map: map as unknown as MapLibreMap, layers, sources };
}

/** A base style in little: ground, a road, the names over it, a shield, and one of Bidean's marks. */
function style(): FakeLayer[] {
  const names = { source: 'openmaptiles', layout: { 'text-field': ['get', 'name'] } };
  return [
    { id: 'background', type: 'background' },
    { id: 'highway_major', type: 'line', source: 'openmaptiles', 'source-layer': 'transportation' },
    {
      id: 'highway-name',
      type: 'symbol',
      'source-layer': 'transportation_name',
      ...names,
      paint: { 'text-color': '#666', 'text-halo-width': 1 },
    },
    {
      id: 'highway-shield',
      type: 'symbol',
      'source-layer': 'transportation_name',
      ...names,
      paint: { 'text-color': '#000' },
    },
    {
      id: 'label_town',
      type: 'symbol',
      'source-layer': 'place',
      ...names,
      paint: { 'text-color': '#000', 'text-halo-color': '#fff', 'text-halo-width': 1 },
    },
    {
      id: 'road_oneway',
      type: 'symbol',
      source: 'openmaptiles',
      'source-layer': 'transportation',
      layout: { 'icon-image': 'oneway' },
    },
    { id: 'incident-closed', type: 'symbol', source: 'incidents', layout: {} },
  ];
}

const visibility = (layers: FakeLayer[], id: string) =>
  layers.find((layer) => layer.id === id)!.layout!['visibility'];
const paint = (layers: FakeLayer[], id: string) => layers.find((layer) => layer.id === id)!.paint;

describe('the aerial photo', () => {
  it('lies under the names, hidden until asked for: a satellite picture from afar, the photo from close', () => {
    const { map, layers, sources } = fakeMap(style());

    addAerial(map, 'highway-name', false);

    expect(layers.map((layer) => layer.id).slice(1, 5)).toEqual([
      'highway_major',
      'aerial-far',
      'aerial',
      'highway-name',
    ]);
    expect(visibility(layers, 'aerial-far')).toBe('none');
    expect(visibility(layers, 'aerial')).toBe('none');
    // Each where the other is not: the photo opens at the zoom the satellite picture is left at, which
    // stays a little further in only as a ground under it.
    const [far, near] = [layers[2], layers[3]];
    expect(near.minzoom).toBe(AERIAL_FROM_ZOOM);
    expect(far.maxzoom).toBeGreaterThan(AERIAL_FROM_ZOOM);
    expect(far.maxzoom).toBeLessThan(AERIAL_FROM_ZOOM + 1);
    // geoEuskadi's WMTS by its RESTful address, a tile being its matrix, row and column; the IGN's by
    // key and value. Both in the tiling scheme of web maps, 256 pixels a tile.
    expect(sources['aerial'].tiles[0]).toMatch(
      /^https:\/\/www\.geo\.euskadi\.eus\/.+\/WMTS\/tile\/1\.0\.0\/U11_WMTS_ORTO\/default\/GoogleMapsCompatible\/\{z\}\/\{y\}\/\{x\}$/,
    );
    expect(sources['aerial-far'].tiles[0]).toMatch(
      /^https:\/\/www\.ign\.es\/wmts\/pnoa-ma\?.*tilematrixset=GoogleMapsCompatible&TileMatrix=\{z\}&TileRow=\{y\}&TileCol=\{x\}$/,
    );
    expect(sources['aerial'].tileSize).toBe(256);
    expect(sources['aerial-far'].tileSize).toBe(256);
    // Nothing is painted for a photo that is not there.
    expect(paint(layers, 'label_town')).toEqual({
      'text-color': '#000',
      'text-halo-color': '#fff',
      'text-halo-width': 1,
    });
  });

  it('paints the names for the photo, and gives them back what they had', () => {
    const { map, layers } = fakeMap(style());
    addAerial(map, 'highway-name', false);
    const before = structuredClone(layers.map((layer) => layer.paint));

    showAerial(map, true);

    expect(visibility(layers, 'aerial-far')).toBe('visible');
    expect(visibility(layers, 'aerial')).toBe('visible');
    const white = {
      'text-color': '#ffffff',
      'text-halo-color': 'rgba(0, 0, 0, 0.8)',
      'text-halo-width': 1.5,
      'text-halo-blur': 0.5,
    };
    expect(paint(layers, 'label_town')).toEqual(white);
    expect(paint(layers, 'highway-name')).toEqual(white);
    // A shield's code is read on its own plate; an arrow has no name; Bidean's marks are its own.
    expect(paint(layers, 'highway-shield')).toEqual({ 'text-color': '#000' });
    expect(paint(layers, 'road_oneway')).toBeUndefined();
    expect(paint(layers, 'incident-closed')).toBeUndefined();

    // Asked for twice, what the names had is still what they had before the photo.
    showAerial(map, true);
    showAerial(map, false);

    expect(visibility(layers, 'aerial-far')).toBe('none');
    expect(visibility(layers, 'aerial')).toBe('none');
    // Also what they did not have: the road names' halo had no colour of its own, and has none again.
    expect(layers.map((layer) => layer.paint ?? {})).toEqual(
      before.map((layerPaint) => layerPaint ?? {}),
    );
  });

  it('is put back with every new style, as it was left, the names painted anew', () => {
    const { map, layers } = fakeMap(style());
    addAerial(map, 'highway-name', true);
    expect(paint(layers, 'label_town')!['text-color']).toBe('#ffffff');

    // The other theme's style: every layer is replaced, the map being the same.
    layers.splice(0, layers.length, ...style());
    addAerial(map, 'highway-name', true);

    expect(visibility(layers, 'aerial')).toBe('visible');
    expect(paint(layers, 'label_town')!['text-color']).toBe('#ffffff');
    // What it gives back then is the new style's own paint, not what was kept of the last one's.
    showAerial(map, false);
    expect(paint(layers, 'label_town')).toEqual({
      'text-color': '#000',
      'text-halo-color': '#fff',
      'text-halo-width': 1,
    });
  });

  it('does nothing on a map that has no photo yet', () => {
    const { map, layers } = fakeMap(style());

    showAerial(map, true);

    expect(layers.map((layer) => layer.id)).not.toContain('aerial');
    expect(paint(layers, 'label_town')!['text-color']).toBe('#000');
  });
});

describe('AerialPhoto', () => {
  it('is off as a visit starts, and one choice for every map of it', () => {
    const choice = TestBed.inject(AerialPhoto);
    expect(choice.shown()).toBe(false);

    choice.toggle();

    expect(TestBed.inject(AerialPhoto).shown()).toBe(true);
    choice.toggle();
    expect(choice.shown()).toBe(false);
  });
});
