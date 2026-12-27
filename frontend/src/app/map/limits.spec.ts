import type { Map as MapLibreMap } from 'maplibre-gl';
import { addLimit, paintLimits } from './limits';

interface FakeLayer {
  id: string;
  type: string;
  source: string;
  filter?: unknown;
  layout?: Record<string, unknown>;
  paint?: Record<string, unknown>;
}

/** As much of a MapLibre map as the limits need: its layers in order, their layout and their paint. */
function fakeMap() {
  const layers: FakeLayer[] = [];
  const layer = (id: string) => layers.find((candidate) => candidate.id === id)!;
  const map = {
    addLayer: (added: FakeLayer) => layers.push(added),
    getLayer: (id: string) => layers.find((candidate) => candidate.id === id),
    setLayoutProperty: (id: string, name: string, value: unknown) => {
      layer(id).layout = { ...layer(id).layout, [name]: value };
    },
    setPaintProperty: (id: string, name: string, value: unknown) => {
      layer(id).paint = { ...layer(id).paint, [name]: value };
    },
  };
  return { map: map as unknown as MapLibreMap, layers, layer };
}

const ROAD_BLUE = '#005cbb';

describe('the dashed limits of a map', () => {
  it('are each a dashed line over an edge of its own, hidden until the photo is there', () => {
    const { map, layers, layer } = fakeMap();
    const lines = ['==', ['geometry-type'], 'LineString'];

    addLimit(map, 'here-radius', 'here', lines as never);
    addLimit(map, 'area-limit', 'area');

    // The edge first: it lies under its line.
    expect(layers.map(({ id }) => id)).toEqual([
      'here-radius-edge',
      'here-radius',
      'area-limit-edge',
      'area-limit',
    ]);
    expect(layers.map(({ source }) => source)).toEqual(['here', 'here', 'area', 'area']);
    // The circle shares its source with the dot of where the visitor is: both of its layers leave it out.
    expect(layer('here-radius-edge').filter).toEqual(lines);
    expect(layer('here-radius').filter).toEqual(lines);
    expect(layer('area-limit').filter).toBeUndefined();
    expect(layer('here-radius').paint?.['line-dasharray']).toEqual([3, 2]);
    expect(layer('here-radius-edge').paint?.['line-dasharray']).toBeUndefined();
    expect(layer('here-radius-edge').layout?.['visibility']).toBe('none');
    expect(layer('area-limit-edge').layout?.['visibility']).toBe('none');
  });

  it("are the road's colour on the base map, and white over a dark edge on the photo", () => {
    const { map, layer } = fakeMap();
    addLimit(map, 'here-radius', 'here');
    addLimit(map, 'area-limit', 'area');

    paintLimits(map, ROAD_BLUE, false);
    for (const id of ['here-radius', 'area-limit']) {
      expect(layer(id).paint).toMatchObject({ 'line-color': ROAD_BLUE, 'line-width': 1.5 });
      expect(layer(`${id}-edge`).layout?.['visibility']).toBe('none');
    }

    paintLimits(map, ROAD_BLUE, true);
    for (const id of ['here-radius', 'area-limit']) {
      expect(layer(id).paint).toMatchObject({ 'line-color': '#ffffff', 'line-width': 2 });
      expect(layer(`${id}-edge`).layout?.['visibility']).toBe('visible');
      // Wider than its line, to show at both sides of it.
      expect(layer(`${id}-edge`).paint?.['line-width']).toBeGreaterThan(2);
    }

    // And back, as the photo is switched off.
    paintLimits(map, ROAD_BLUE, false);
    expect(layer('area-limit').paint).toMatchObject({ 'line-color': ROAD_BLUE, 'line-width': 1.5 });
    expect(layer('area-limit-edge').layout?.['visibility']).toBe('none');
  });

  it('leave alone a limit the map does not have yet', () => {
    const { map, layers } = fakeMap();
    addLimit(map, 'area-limit', 'area');

    expect(() => paintLimits(map, ROAD_BLUE, true)).not.toThrow();
    expect(layers.map(({ id }) => id)).toEqual(['area-limit-edge', 'area-limit']);
  });
});
