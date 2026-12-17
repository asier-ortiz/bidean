import type { Map as MapLibreMap } from 'maplibre-gl';
import { ATTRIBUTION_OPEN_MS, foldAttributionSoon } from './attribution';

describe('foldAttributionSoon', () => {
  afterEach(() => vi.useRealTimers());

  /** A map's container with MapLibre's compact credits, open, and the map's event wiring. */
  function fakeMap() {
    const container = document.createElement('div');
    container.innerHTML =
      '<details class="maplibregl-ctrl-attrib maplibregl-compact maplibregl-compact-show"></details>';
    const listeners = new Map<string, () => void>();
    const map = {
      getContainer: () => container,
      on: (event: string, listener: () => void) => listeners.set(event, listener),
      off: (event: string) => listeners.delete(event),
    } as unknown as MapLibreMap;
    const open = () =>
      container
        .querySelector('.maplibregl-ctrl-attrib')!
        .classList.contains('maplibregl-compact-show');
    return { map, listeners, open };
  }

  it('folds the credits five seconds after the map loads', () => {
    vi.useFakeTimers();
    const { map, listeners, open } = fakeMap();
    foldAttributionSoon(map);

    vi.advanceTimersByTime(ATTRIBUTION_OPEN_MS - 1);
    expect(open()).toBe(true);
    vi.advanceTimersByTime(1);
    expect(open()).toBe(false);
    expect(listeners.size).toBe(0);
  });

  it('folds them at the first zoom, drag or touch', () => {
    const { map, listeners, open } = fakeMap();
    foldAttributionSoon(map);

    listeners.get('zoomstart')!();
    expect(open()).toBe(false);
    expect(listeners.size).toBe(0);
  });
});
