-- Incidents from the live DATEX II feed, kept after they clear: when a situation leaves the feed it
-- becomes CLEARED with the time it was first missed, which gives every incident a measured duration.
CREATE TABLE incident
(
    id               TEXT PRIMARY KEY,           -- DATEX situation id, stable across publications
    type             TEXT                     NOT NULL,
    detail           TEXT                     NOT NULL,
    road             TEXT,
    km_from          DOUBLE PRECISION,
    km_to            DOUBLE PRECISION,
    direction        TEXT,
    municipality     TEXT,
    province         TEXT,
    traffic_impact   TEXT,
    geometry         geometry(Geometry, 4326),
    version          INT                      NOT NULL,
    created_at       TIMESTAMP WITH TIME ZONE NOT NULL,
    valid_from       TIMESTAMP WITH TIME ZONE NOT NULL,
    valid_until      TIMESTAMP WITH TIME ZONE,
    status           TEXT                     NOT NULL,
    first_seen_at    TIMESTAMP WITH TIME ZONE NOT NULL,
    last_seen_at     TIMESTAMP WITH TIME ZONE NOT NULL,
    -- Publication time of the first snapshot the situation was missing from; the clearance happened
    -- between last_seen_at and this moment.
    missing_since    TIMESTAMP WITH TIME ZONE,
    missed_snapshots INT                      NOT NULL DEFAULT 0,
    cleared_at       TIMESTAMP WITH TIME ZONE,
    CONSTRAINT incident_status_check CHECK (status IN ('ACTIVE', 'CLEARED'))
);

CREATE INDEX incident_active_road_idx ON incident (road) WHERE status = 'ACTIVE';
CREATE INDEX incident_geometry_idx ON incident USING gist (geometry);
-- Typical durations per road and type are computed over cleared incidents.
CREATE INDEX incident_cleared_idx ON incident (road, type) WHERE status = 'CLEARED';
