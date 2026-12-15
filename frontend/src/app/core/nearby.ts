import { FeatureCameraProperties, Geometry, RoadKilometres } from '../api/models';
import { LonLat, distanceBetween, flatten, fromOrigin } from './geo';
import { Incident } from './incidents';

/** A road near the visitor: how far it is, and at which kilometre it passes closest. */
export interface NearRoad {
  road: string;
  km: number;
  /** Metres, in a straight line. */
  distance: number;
}

export interface NearIncident {
  incident: Incident;
  /** Metres. */
  distance: number;
  /**
   * True when the incident has no position and the distance was measured along a road near the
   * visitor, by its kilometres: an estimate, never shorter than the straight line.
   */
  alongRoad: boolean;
}

export interface NearCamera {
  camera: FeatureCameraProperties;
  /** Metres, in a straight line. */
  distance: number;
}

/**
 * Two kilometre points further apart than this are not joined, as on the server: the road may bend
 * anywhere in between.
 */
const MAX_GAP_KM = 5;

/**
 * Nor are two points much further apart in a straight line than along the road (with a kilometre of
 * leeway for the spread of the reports): one of them is in the wrong place, and the segment would
 * cross land the road never goes near.
 */
const LEEWAY_METRES = 1000;

interface KilometreMark {
  km: number;
  position: LonLat;
}

/**
 * Every road by how close it passes, nearest first, from the kilometre index. A road the index does
 * not know is placed by its cameras, which have both a kilometre and a position.
 */
export function nearbyRoads(
  here: LonLat,
  kilometres: readonly RoadKilometres[],
  cameras: readonly FeatureCameraProperties[],
): NearRoad[] {
  const marks = new Map<string, KilometreMark[]>();
  for (const road of kilometres) {
    marks.set(
      road.road,
      road.points.map((point) => ({ km: point.km, position: [point.lon, point.lat] })),
    );
  }
  const byCameras = new Map<string, KilometreMark[]>();
  for (const camera of cameras) {
    const { road, km } = camera.properties;
    if (road && km !== null && camera.geometry?.type === 'Point' && !marks.has(road)) {
      const position = lonLat(camera.geometry.coordinates);
      byCameras.set(road, [...(byCameras.get(road) ?? []), { km, position }]);
    }
  }
  for (const [road, list] of byCameras) {
    marks.set(
      road,
      list.sort((a, b) => a.km - b.km),
    );
  }

  const flat = flatten(here);
  const near: NearRoad[] = [];
  for (const [road, list] of marks) {
    const nearest = nearestMark(list, flat);
    if (nearest) {
      near.push({ road, ...nearest });
    }
  }
  return near.sort((a, b) => a.distance - b.distance || a.road.localeCompare(b.road));
}

function nearestMark(
  marks: readonly KilometreMark[],
  flat: (position: LonLat) => [number, number],
): { km: number; distance: number } | null {
  let best: { km: number; distance: number } | null = null;
  const points = marks.map((mark) => flat(mark.position));
  marks.forEach((mark, index) => {
    const distance = Math.hypot(points[index][0], points[index][1]);
    if (best === null || distance < best.distance) {
      best = { km: mark.km, distance };
    }
    const next = marks[index + 1];
    if (next === undefined) {
      return;
    }
    const gap = next.km - mark.km;
    const a = points[index];
    const b = points[index + 1];
    if (gap > MAX_GAP_KM || Math.hypot(b[0] - a[0], b[1] - a[1]) > gap * 1000 + LEEWAY_METRES) {
      return;
    }
    const segment = fromOrigin(a, b);
    if (segment.distance < best!.distance) {
      best = { km: mark.km + segment.at * gap, distance: segment.distance };
    }
  });
  return best;
}

/**
 * The incidents within a radius, nearest first. One with a position is measured to it; one without,
 * along the road from where the visitor is nearest to it, when that road is within the radius.
 */
export function nearbyIncidents(
  here: LonLat,
  incidents: readonly Incident[],
  roads: readonly NearRoad[],
  radius: number,
): NearIncident[] {
  const flat = flatten(here);
  const roadsByCode = new Map(roads.map((road) => [road.road, road]));
  const near: NearIncident[] = [];
  for (const incident of incidents) {
    const { road, kmFrom, kmTo } = incident.properties;
    if (incident.geometry) {
      const distance = distanceTo(incident.geometry, flat);
      if (distance !== null && distance <= radius) {
        near.push({ incident, distance, alongRoad: false });
      }
      continue;
    }
    const nearRoad = road ? roadsByCode.get(road) : undefined;
    if (nearRoad && kmFrom !== null) {
      const low = Math.min(kmFrom, kmTo ?? kmFrom);
      const high = Math.max(kmFrom, kmTo ?? kmFrom);
      const along = Math.max(0, low - nearRoad.km, nearRoad.km - high) * 1000;
      const distance = nearRoad.distance + along;
      if (distance <= radius) {
        near.push({ incident, distance, alongRoad: true });
      }
    }
  }
  return near.sort((a, b) => a.distance - b.distance);
}

/** The cameras within a radius, nearest first. */
export function nearbyCameras(
  here: LonLat,
  cameras: readonly FeatureCameraProperties[],
  radius: number,
): NearCamera[] {
  return cameras
    .flatMap((camera) =>
      camera.geometry?.type === 'Point'
        ? [
            {
              camera,
              distance: distanceBetween(here, lonLat(camera.geometry.coordinates)),
            },
          ]
        : [],
    )
    .filter((near) => near.distance <= radius)
    .sort((a, b) => a.distance - b.distance);
}

function lonLat(coordinates: readonly number[]): LonLat {
  return [coordinates[0], coordinates[1]];
}

function distanceTo(
  geometry: Geometry,
  flat: (position: LonLat) => [number, number],
): number | null {
  switch (geometry.type) {
    case 'Point': {
      const [x, y] = flat(lonLat(geometry.coordinates));
      return Math.hypot(x, y);
    }
    case 'LineString': {
      const points = geometry.coordinates.map((position) => flat(lonLat(position)));
      if (points.length === 1) {
        return Math.hypot(points[0][0], points[0][1]);
      }
      let nearest = Infinity;
      for (let index = 0; index + 1 < points.length; index++) {
        nearest = Math.min(nearest, fromOrigin(points[index], points[index + 1]).distance);
      }
      return Number.isFinite(nearest) ? nearest : null;
    }
    default:
      return null;
  }
}

/** How far a camera may be from an incident and still show what traffic is like there. */
export const CAMERA_REACH_METRES = 5000;

/**
 * The camera of a road nearest to one of its incidents, within reach. Measured on the map when both
 * have a position, else along the road between their kilometres.
 */
export function nearestCamera(
  incident: Incident,
  cameras: readonly FeatureCameraProperties[],
  reach = CAMERA_REACH_METRES,
): NearCamera | null {
  const { kmFrom, kmTo } = incident.properties;
  let nearest: NearCamera | null = null;
  for (const camera of cameras) {
    let distance: number | null = null;
    if (incident.geometry && camera.geometry?.type === 'Point') {
      distance = distanceTo(incident.geometry, flatten(lonLat(camera.geometry.coordinates)));
    } else if (kmFrom !== null && camera.properties.km !== null) {
      const low = Math.min(kmFrom, kmTo ?? kmFrom);
      const high = Math.max(kmFrom, kmTo ?? kmFrom);
      distance = Math.max(0, low - camera.properties.km, camera.properties.km - high) * 1000;
    }
    if (
      distance !== null &&
      distance <= reach &&
      (nearest === null || distance < nearest.distance)
    ) {
      nearest = { camera, distance };
    }
  }
  return nearest;
}
