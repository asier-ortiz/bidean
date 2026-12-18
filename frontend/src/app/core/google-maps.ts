import { BoundingBox } from '../api/models';

/** A phone held upright, less the bars of the app: what the rectangle has to fit in. */
const WIDTH_PX = 360;
const HEIGHT_PX = 480;

/** Google Maps draws the world in 256 px at zoom 0, and twice as wide with each zoom after. */
const WORLD_PX = 256;

/** Closer than this a town is a few streets; further out the Basque Country is a dot. */
const NEAREST = 16;
const FURTHEST = 7;

/**
 * Google Maps over a rectangle, with its traffic layer on: where the cars are slow, which the
 * official feeds do not say and Bidean therefore cannot. The address is the one Google documents for
 * links to its maps (Maps URLs: `map_action=map`, `layer=traffic`); it needs no key, loads nothing
 * until it is followed, and on a phone opens the app when there is one.
 */
export function googleMapsTraffic(bounds: BoundingBox): string {
  const latitude = (bounds.minLat + bounds.maxLat) / 2;
  const longitude = (bounds.minLon + bounds.maxLon) / 2;
  const across = Math.max(bounds.maxLon - bounds.minLon, 1e-6) / 360;
  const down = Math.max(mercator(bounds.maxLat) - mercator(bounds.minLat), 1e-6) / (2 * Math.PI);
  const fits = Math.min(
    Math.log2(WIDTH_PX / (WORLD_PX * across)),
    Math.log2(HEIGHT_PX / (WORLD_PX * down)),
  );
  const zoom = Math.max(FURTHEST, Math.min(NEAREST, Math.floor(fits)));
  const center = `${latitude.toFixed(5)}%2C${longitude.toFixed(5)}`;
  return `https://www.google.com/maps/@?api=1&map_action=map&center=${center}&zoom=${zoom}&layer=traffic`;
}

/** How far north a latitude is drawn on a Mercator map, in radians of the map's own height. */
function mercator(latitude: number): number {
  return Math.log(Math.tan(Math.PI / 4 + (latitude * Math.PI) / 360));
}
