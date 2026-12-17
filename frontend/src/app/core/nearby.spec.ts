import { FeatureCameraProperties, Geometry, RoadKilometres } from '../api/models';
import { LonLat, boundsAround, circle, distanceBetween } from './geo';
import { Incident } from './incidents';
import { nearbyCameras, nearbyIncidents, nearbyRoads, nearestCamera } from './nearby';

// Around 43° N a degree of longitude is about 81.4 km, and one of latitude about 111.2 km.
const HERE: LonLat = [-2.9, 43.0];
/** 0.01° north of here: about 1,112 m. */
const NORTH = 43.01;

describe('nearbyRoads', () => {
  it('finds the kilometre where a road passes closest, between two known points', () => {
    const [ap68] = nearbyRoads(HERE, [road('AP-68', [10, -2.91, NORTH], [11, -2.89, NORTH])], []);

    expect(ap68.road).toBe('AP-68');
    expect(ap68.km).toBeCloseTo(10.5, 2);
    expect(ap68.distance).toBeCloseTo(1112, -1);
  });

  it('does not join points too far apart along the road, or in a straight line', () => {
    const roads = nearbyRoads(
      HERE,
      [
        // Eight kilometres apart along the road: it may bend anywhere in between.
        road('BI-1', [1, -2.95, NORTH], [9, -2.84, NORTH]),
        // One kilometre apart along the road, but eight in a line: one of them is misplaced.
        road('BI-2', [1, -2.95, NORTH], [2, -2.84, NORTH]),
      ],
      [],
    );

    expect(roads.map((near) => [near.road, near.km])).toEqual([
      ['BI-1', 1],
      ['BI-2', 1],
    ]);
    expect(roads[0].distance).toBeGreaterThan(4000);
  });

  it('places a road the index does not know by its cameras, nearest road first', () => {
    const roads = nearbyRoads(
      HERE,
      [road('AP-68', [10, -2.91, NORTH], [11, -2.89, NORTH])],
      [
        camera('GI-20', 3, [-2.901, 43.002]),
        camera('GI-20', 4, [-2.9, 43.05]),
        // The index already knows the AP-68: its cameras add nothing.
        camera('AP-68', 30, [-2.9, 43.0]),
      ],
    );

    expect(roads.map((near) => near.road)).toEqual(['GI-20', 'AP-68']);
    expect(roads[0].km).toBeCloseTo(3, 1);
    expect(roads[0].distance).toBeLessThan(300);
    expect(roads[1].km).toBeCloseTo(10.5, 2);
  });
});

describe('nearbyIncidents', () => {
  const roads = nearbyRoads(HERE, [road('AP-68', [10, -2.91, NORTH], [11, -2.89, NORTH])], []);

  it('measures to the position of an incident, and leaves out what is beyond the radius', () => {
    const near = nearbyIncidents(
      HERE,
      [
        incident('far', 'BI-1', null, { type: 'Point', coordinates: [-2.9, 43.2] }),
        incident('point', 'BI-1', null, { type: 'Point', coordinates: [-2.9, 43.005] }),
        incident('line', 'BI-2', null, {
          type: 'LineString',
          coordinates: [
            [-2.95, 42.98],
            [-2.85, 42.98],
          ],
        }),
      ],
      roads,
      10_000,
    );

    expect(near.map((entry) => entry.incident.id)).toEqual(['point', 'line']);
    expect(near[0].distance).toBeCloseTo(556, -1);
    expect(near[1].distance).toBeCloseTo(2224, -1);
    expect(near.every((entry) => !entry.alongRoad)).toBe(true);
  });

  it('measures one without a position along a near road, from where the visitor is closest to it', () => {
    const near = nearbyIncidents(
      HERE,
      [
        incident('ahead', 'AP-68', 14, null),
        incident('here', 'AP-68', 9, null, 12),
        incident('too far along', 'AP-68', 40, null),
        incident('other road', 'A-8', 10, null),
      ],
      roads,
      10_000,
    );

    expect(near.map((entry) => [entry.incident.id, Math.round(entry.distance)])).toEqual([
      ['here', 1112],
      ['ahead', 1112 + 3500],
    ]);
    expect(near.every((entry) => entry.alongRoad)).toBe(true);
  });
});

describe('nearbyCameras', () => {
  it('lists the cameras within the radius, nearest first', () => {
    const near = nearbyCameras(
      HERE,
      [
        camera('A-8', 1, [-2.9, 43.05]),
        camera('A-8', 2, [-2.9, 43.001]),
        camera('A-8', 3, [-2.9, 43.5]),
      ],
      10_000,
    );

    expect(near.map((entry) => entry.camera.properties.km)).toEqual([2, 1]);
  });
});

describe('nearestCamera', () => {
  it('measures on the map when the incident has a position', () => {
    const accident = incident('1', 'AP-68', 10, { type: 'Point', coordinates: [...HERE] });
    const near = nearestCamera(accident, [
      // Its kilometre says right there, but it is 1.1 km away: the position wins.
      camera('AP-68', 10, [-2.9, NORTH]),
      camera('AP-68', 12, [-2.9, 43.005]),
    ]);

    expect(near?.camera.id).toBe('AP-68:12');
    expect(near?.distance).toBeCloseTo(556, -1);
  });

  it('measures along the road when the incident has only kilometres', () => {
    const works = incident('1', 'AP-68', 20, null, 24);
    const near = nearestCamera(works, [
      camera('AP-68', 17, HERE),
      camera('AP-68', 22.5, HERE),
      camera('AP-68', 26, HERE),
    ]);

    expect(near).toEqual({ camera: expect.objectContaining({ id: 'AP-68:22.5' }), distance: 0 });
  });

  it('finds none beyond reach', () => {
    const works = incident('1', 'AP-68', 20, null);

    expect(nearestCamera(works, [camera('AP-68', 26, HERE)])).toBeNull();
    expect(nearestCamera(works, [camera('AP-68', 26, HERE)], 7000)?.distance).toBe(6000);
  });
});

describe('geo', () => {
  it('measures by the great circle', () => {
    expect(distanceBetween([-2.9, 43.0], [-2.9, 43.01])).toBeCloseTo(1112, -1);
    expect(distanceBetween([-2.935, 43.263], [-1.981, 43.318])).toBeCloseTo(77_600, -3);
  });

  it('draws a closed circle inside the rectangle around it', () => {
    const ring = circle(HERE, 5000, 16);
    const box = boundsAround(HERE, 5000);

    expect(ring).toHaveLength(17);
    expect(ring[0]).toEqual(ring[16]);
    for (const position of ring) {
      expect(distanceBetween(HERE, position)).toBeCloseTo(5000, -1);
      expect(position[0]).toBeGreaterThanOrEqual(box.minLon - 1e-9);
      expect(position[0]).toBeLessThanOrEqual(box.maxLon + 1e-9);
      expect(position[1]).toBeGreaterThanOrEqual(box.minLat - 1e-9);
      expect(position[1]).toBeLessThanOrEqual(box.maxLat + 1e-9);
    }
  });
});

function road(code: string, ...points: [number, number, number][]): RoadKilometres {
  return { road: code, points: points.map(([km, lon, lat]) => ({ km, lon, lat })) };
}

function camera(road: string, km: number, at: LonLat): FeatureCameraProperties {
  return {
    type: 'Feature',
    id: `${road}:${km}`,
    geometry: { type: 'Point', coordinates: [...at] },
    properties: {
      name: `${road} km ${km}`,
      road,
      km,
      address: null,
      sourceId: '1',
      imageAt: null,
      updatedAt: '2026-12-14T08:00:00Z',
    },
  };
}

function incident(
  id: string,
  road: string,
  km: number | null,
  geometry: Geometry | null,
  kmTo: number | null = null,
): Incident {
  return {
    type: 'Feature',
    id,
    geometry,
    properties: {
      type: 'ROADWORKS',
      detail: 'unknown',
      road,
      kmFrom: km,
      kmTo,
      validFrom: '2026-12-14T08:00:00Z',
      upcoming: false,
    },
  } as unknown as Incident;
}
