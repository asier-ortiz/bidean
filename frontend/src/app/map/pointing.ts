/** A point of the screen, in pixels. */
export interface ScreenPoint {
  x: number;
  y: number;
}

/** A line or several, as GeoJSON has them: anything else is no road. */
export interface Lines {
  type: string;
  coordinates: unknown;
}

/**
 * How far, in pixels, a point of the screen is from the nearest line of a geometry, through the
 * map's own projection. Anything but a line or several is infinitely far: it is no road.
 */
export function distanceInPixels(
  project: (position: [number, number]) => ScreenPoint,
  point: ScreenPoint,
  geometry: Lines,
): number {
  const lines =
    geometry.type === 'LineString'
      ? [geometry.coordinates as [number, number][]]
      : geometry.type === 'MultiLineString'
        ? (geometry.coordinates as [number, number][][])
        : [];
  let nearest = Infinity;
  for (const line of lines) {
    const pixels = line.map(project);
    pixels.forEach((end, i) => {
      const start = pixels[i - 1] ?? end;
      nearest = Math.min(nearest, toSegment(point, start, end));
    });
  }
  return nearest;
}

function toSegment(point: ScreenPoint, start: ScreenPoint, end: ScreenPoint): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const squared = dx * dx + dy * dy;
  const along =
    squared === 0
      ? 0
      : Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / squared));
  return Math.hypot(start.x + along * dx - point.x, start.y + along * dy - point.y);
}
