/** A box on the screen, as `getBoundingClientRect` gives an element's. */
export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * How far a map has to move for a popup to lie wholly inside it, a margin from its edges: in pixels,
 * right and down, as MapLibre's `panBy` takes them. Nothing where it already does.
 *
 * MapLibre opens a popup towards the side of its mark that has more room, and on a small map, a
 * phone's, that is often not room enough: the popup was cut off at the map's edge. Where it is too
 * big to fit at all, its top and its left are what is kept in: its first line, which names it.
 */
export function shiftIntoView(popup: Box, map: Box, margin: number): [number, number] {
  return [
    along(popup.left, popup.right, map.left + margin, map.right - margin),
    along(popup.top, popup.bottom, map.top + margin, map.bottom - margin),
  ];
}

/** The same along one line: what spans `from` to `to`, into the room between `min` and `max`. */
function along(from: number, to: number, min: number, max: number): number {
  if (from < min || to - from > max - min) {
    return from - min;
  }
  return to > max ? to - max : 0;
}
