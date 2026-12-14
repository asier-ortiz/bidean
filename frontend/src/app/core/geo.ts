import { BoundingBox } from '../api/models';

/** A position as GeoJSON writes it: [longitude, latitude] in WGS 84. */
export type LonLat = readonly [number, number];

/** Mean radius of the Earth, in metres. */
const EARTH = 6_371_008.8;
const RADIANS = Math.PI / 180;

/**
 * Metres east and north of an origin. Flat, so only good for a few tens of kilometres around it: the
 * scale of "near me", where it errs by less than a position from a phone does.
 */
export function flatten(origin: LonLat): (position: LonLat) => [number, number] {
  const east = Math.cos(origin[1] * RADIANS) * RADIANS * EARTH;
  const north = RADIANS * EARTH;
  return (position) => [(position[0] - origin[0]) * east, (position[1] - origin[1]) * north];
}

/** How far the origin of a flattened plane is from a segment, and where along it the nearest point is (0–1). */
export function fromOrigin(
  a: [number, number],
  b: [number, number],
): { distance: number; at: number } {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const length = dx * dx + dy * dy;
  const at = length === 0 ? 0 : Math.min(1, Math.max(0, -(a[0] * dx + a[1] * dy) / length));
  return { distance: Math.hypot(a[0] + at * dx, a[1] + at * dy), at };
}

/** Metres between two positions, by the great circle. */
export function distanceBetween(a: LonLat, b: LonLat): number {
  const dLat = (b[1] - a[1]) * RADIANS;
  const dLon = (b[0] - a[0]) * RADIANS;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(a[1] * RADIANS) * Math.cos(b[1] * RADIANS) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** A ring of positions around a centre, closed, for drawing a radius on a map. */
export function circle(centre: LonLat, metres: number, steps = 64): LonLat[] {
  const east = metres / (Math.cos(centre[1] * RADIANS) * RADIANS * EARTH);
  const north = metres / (RADIANS * EARTH);
  const ring: LonLat[] = [];
  for (let step = 0; step <= steps; step++) {
    const angle = (2 * Math.PI * step) / steps;
    ring.push([centre[0] + east * Math.cos(angle), centre[1] + north * Math.sin(angle)]);
  }
  return ring;
}

/** The rectangle around a circle. */
export function boundsAround(centre: LonLat, metres: number): BoundingBox {
  const east = metres / (Math.cos(centre[1] * RADIANS) * RADIANS * EARTH);
  const north = metres / (RADIANS * EARTH);
  return {
    minLon: centre[0] - east,
    minLat: centre[1] - north,
    maxLon: centre[0] + east,
    maxLat: centre[1] + north,
  };
}
