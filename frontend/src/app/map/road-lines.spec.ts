import type { Map as MapLibreMap } from 'maplibre-gl';
import {
  addRoadLine,
  paintRoadLines,
  setRoadLineFilter,
  setRoadLineOpacity,
  setRoadLineZoomRange,
  showRoadLine,
} from './road-lines';

interface FakeLayer {
  id: string;
  type: string;
  source: string;
  filter?: unknown;
  minzoom?: number;
  maxzoom?: number;
  layout?: Record<string, unknown>;
  paint?: Record<string, unknown>;
}

/** As much of a MapLibre map as the roads' lines need: its layers in order, and what is set on them. */
function fakeMap() {
  const layers: FakeLayer[] = [];
  const layer = (id: string) => layers.find((candidate) => candidate.id === id)!;
  const map = {
    addLayer: (added: FakeLayer, before?: string) => {
      const at = before ? layers.findIndex((candidate) => candidate.id === before) : -1;
      layers.splice(at < 0 ? layers.length : at, 0, added);
    },
    getLayer: (id: string) => layers.find((candidate) => candidate.id === id),
    getLayoutProperty: (id: string, name: string) => layer(id).layout?.[name],
    setLayoutProperty: (id: string, name: string, value: unknown) => {
      layer(id).layout = { ...layer(id).layout, [name]: value };
    },
    setPaintProperty: (id: string, name: string, value: unknown) => {
      layer(id).paint = { ...layer(id).paint, [name]: value };
    },
    setFilter: (id: string, filter: unknown) => {
      layer(id).filter = filter;
    },
    setLayerZoomRange: (id: string, from: number, to: number) => {
      layer(id).minzoom = from;
      layer(id).maxzoom = to;
    },
  };
  return { map: map as unknown as MapLibreMap, layers, layer };
}

const PALE_MAP_BLUE = '#005cbb';
const DARK_MAP_BLUE = '#abc7ff';
/** The widths of an interpolation by zoom, at its three stops. */
const widths = (expression: unknown) => {
  const stops = expression as unknown[];
  return [stops[4], stops[6], stops[8]];
};

describe('the lines roads are drawn with', () => {
  it('lie each over its own edge, under the names, and the edge is hidden until the photo', () => {
    const { map, layers, layer } = fakeMap();
    layers.push({ id: 'names', type: 'symbol', source: 'base' });

    addRoadLine(map, 'rest', { source: 'rest' }, 'names', true);
    addRoadLine(map, 'followed', { source: 'followed' }, 'names');
    addRoadLine(map, 'road', { source: 'base', 'source-layer': 'roads', filter: ['any'] }, 'names');

    expect(layers.map(({ id }) => id)).toEqual([
      'rest-edge',
      'rest',
      'followed-edge',
      'followed',
      'road-edge',
      'road',
      'names',
    ]);
    for (const id of ['rest', 'followed', 'road']) {
      expect(layer(`${id}-edge`).source).toBe(layer(id).source);
      expect(layer(`${id}-edge`).layout?.['visibility']).toBe('none');
    }
    expect(layer('road-edge')).toMatchObject({ 'source-layer': 'roads', filter: ['any'] });
    // The rest of a drive is dashed, its dashes cut square; its edge runs on under the gaps.
    expect(layer('rest').paint?.['line-dasharray']).toEqual([2, 2]);
    expect(layer('rest').layout?.['line-cap']).toBe('butt');
    expect(layer('rest-edge').paint?.['line-dasharray']).toBeUndefined();
    expect(layer('followed').layout?.['line-cap']).toBe('round');
    // The page's road is wider than the visitor's, and those than the rest of a drive.
    expect(widths(layer('rest').paint?.['line-width'])).toEqual([1.5, 2.5, 4]);
    expect(widths(layer('followed').paint?.['line-width'])).toEqual([2.5, 4.5, 9]);
    expect(widths(layer('road').paint?.['line-width'])).toEqual([4, 7, 14]);
    // An edge is a rim at each side of its line: the gap between the two is the line, but for what
    // each reaches under it, and never less than nothing.
    expect(widths(layer('followed-edge').paint?.['line-gap-width'])).toEqual([0.5, 2.5, 7]);
    expect(widths(layer('rest-edge').paint?.['line-gap-width'])).toEqual([0, 0.5, 2]);
  });

  it("are the pale map's blue on it, and the colour given them with an edge over the photo", () => {
    const { map, layer } = fakeMap();
    addRoadLine(map, 'followed', { source: 'followed' }, undefined);
    addRoadLine(map, 'road-trace', { source: 'road-trace' }, undefined);

    paintRoadLines(map, PALE_MAP_BLUE, false);
    for (const id of ['followed', 'road-trace']) {
      expect(layer(id).paint?.['line-color']).toBe(PALE_MAP_BLUE);
      expect(layer(`${id}-edge`).layout?.['visibility']).toBe('none');
    }

    paintRoadLines(map, DARK_MAP_BLUE, true);
    for (const id of ['followed', 'road-trace']) {
      expect(layer(id).paint?.['line-color']).toBe(DARK_MAP_BLUE);
      expect(layer(`${id}-edge`).layout?.['visibility']).toBe('visible');
      expect(layer(`${id}-edge`).paint?.['line-color']).toBe('#000000');
    }

    // And back, as the photo is switched off.
    paintRoadLines(map, PALE_MAP_BLUE, false);
    expect(layer('followed').paint?.['line-color']).toBe(PALE_MAP_BLUE);
    expect(layer('followed-edge').layout?.['visibility']).toBe('none');
  });

  it('leave alone a line the map does not have yet', () => {
    const { map, layers } = fakeMap();
    addRoadLine(map, 'rest', { source: 'rest' }, undefined, true);

    expect(() => paintRoadLines(map, DARK_MAP_BLUE, true)).not.toThrow();
    expect(layers.map(({ id }) => id)).toEqual(['rest-edge', 'rest']);
  });

  it('give no edge to a line that is not drawn, on the photo either', () => {
    const { map, layer } = fakeMap();
    addRoadLine(map, 'road', { source: 'base' }, undefined);
    addRoadLine(map, 'road-trace', { source: 'road-trace' }, undefined);

    // A road drawn by its exact course alone: the tiles' pieces of it are hidden.
    showRoadLine(map, 'road', false);
    paintRoadLines(map, DARK_MAP_BLUE, true);
    expect(layer('road').layout?.['visibility']).toBe('none');
    expect(layer('road-edge').layout?.['visibility']).toBe('none');
    expect(layer('road-trace-edge').layout?.['visibility']).toBe('visible');

    // Shown again over the photo, it comes with its edge; and off the photo, without.
    showRoadLine(map, 'road', true);
    expect(layer('road-edge').layout?.['visibility']).toBe('visible');
    paintRoadLines(map, PALE_MAP_BLUE, false);
    showRoadLine(map, 'road', true);
    expect(layer('road-edge').layout?.['visibility']).toBe('none');
  });

  it('fade with their edges from close in when asked to, and are as solid as told', () => {
    const { map, layer } = fakeMap();
    addRoadLine(map, 'followed', { source: 'followed' }, undefined);

    // On the base map: solid at every zoom, and the edge as dark as it is.
    setRoadLineOpacity(map, 'followed', 1, false);
    expect(layer('followed').paint?.['line-opacity']).toBe(1);
    expect(layer('followed-edge').paint?.['line-opacity']).toBe(0.6);

    // Over the photo: from zoom 13 the road shows through, down to three tenths at 16.
    setRoadLineOpacity(map, 'followed', 1, true);
    expect(layer('followed').paint?.['line-opacity']).toEqual([
      'interpolate',
      ['linear'],
      ['zoom'],
      13,
      1,
      16,
      0.3,
    ]);
    const edge = layer('followed-edge').paint?.['line-opacity'] as unknown[];
    expect(edge.slice(0, 5)).toEqual(['interpolate', ['linear'], ['zoom'], 13, 0.6]);
    expect(edge[6]).toBeCloseTo(0.18);

    // The lines that are not the one pointed at: faint, and their edges fainter.
    setRoadLineOpacity(map, 'followed', 0.35, false);
    expect(layer('followed').paint?.['line-opacity']).toBe(0.35);
    expect(layer('followed-edge').paint?.['line-opacity']).toBeCloseTo(0.21);
  });

  it('take their edges along when what they draw changes, or the zooms they are drawn at', () => {
    const { map, layer } = fakeMap();
    addRoadLine(
      map,
      'followed-pointed',
      { source: 'followed', filter: ['==', 'road', ''] },
      undefined,
    );
    addRoadLine(map, 'road-trace', { source: 'road-trace', maxzoom: 14 }, undefined);
    expect(layer('road-trace-edge').maxzoom).toBe(14);

    setRoadLineFilter(map, 'followed-pointed', ['==', ['get', 'road'], 'AP-8']);
    expect(layer('followed-pointed').filter).toEqual(['==', ['get', 'road'], 'AP-8']);
    expect(layer('followed-pointed-edge').filter).toEqual(['==', ['get', 'road'], 'AP-8']);

    setRoadLineZoomRange(map, 'road-trace', 0, 24);
    expect(layer('road-trace')).toMatchObject({ minzoom: 0, maxzoom: 24 });
    expect(layer('road-trace-edge')).toMatchObject({ minzoom: 0, maxzoom: 24 });
  });
});
