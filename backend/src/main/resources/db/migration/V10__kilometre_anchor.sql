-- Where the live feed places a road's kilometre points: each time it gives an incident's coordinates
-- with its kilometres, that is where the Traffic Directorate puts them. One row per incident and
-- kilometre, whole kilometres only, as the history's index. The kilometre index prefers them to the
-- history's medians, and learns from them the roads and stretches the history does not cover (the
-- Provincial Council of Gipuzkoa's network, for one).
CREATE TABLE kilometre_anchor
(
    incident_id TEXT                     NOT NULL,
    road        TEXT                     NOT NULL,
    km          INT                      NOT NULL,
    location    geometry(Point, 4326)    NOT NULL,
    seen_at     TIMESTAMP WITH TIME ZONE NOT NULL,
    PRIMARY KEY (incident_id, km)
);

CREATE INDEX kilometre_anchor_road_km ON kilometre_anchor (road, km);

-- What the feed has published since ingestion started: a point at its first kilometre, a stretch at
-- both ends (published stretches run from their first kilometre to their last).
INSERT INTO kilometre_anchor (incident_id, road, km, location, seen_at)
SELECT id, road, CAST(round(km_from) AS INT), geometry, last_seen_at
FROM incident
WHERE road IS NOT NULL
  AND km_from >= 0
  AND abs(km_from - round(km_from)) <= 0.05
  AND km_to IS NULL
  AND GeometryType(geometry) = 'POINT'
UNION ALL
SELECT id, road, CAST(round(km_from) AS INT), ST_StartPoint(geometry), last_seen_at
FROM incident
WHERE road IS NOT NULL
  AND km_from >= 0
  AND abs(km_from - round(km_from)) <= 0.05
  AND km_to IS NOT NULL
  AND round(km_to) <> round(km_from)
  AND GeometryType(geometry) = 'LINESTRING'
UNION ALL
SELECT id, road, CAST(round(km_to) AS INT), ST_EndPoint(geometry), last_seen_at
FROM incident
WHERE road IS NOT NULL
  AND km_to >= 0
  AND abs(km_to - round(km_to)) <= 0.05
  AND round(km_to) <> round(km_from)
  AND GeometryType(geometry) = 'LINESTRING'
ON CONFLICT DO NOTHING;
