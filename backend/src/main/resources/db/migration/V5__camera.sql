-- Traffic cameras from Open Data Euskadi, with every position transformed to WGS 84 on insert.
CREATE TABLE camera
(
    id         TEXT PRIMARY KEY,                 -- "<sourceId>:<cameraId>"
    source_id  TEXT                     NOT NULL,
    name       TEXT                     NOT NULL,
    road       TEXT,
    km         DOUBLE PRECISION,
    address    TEXT,
    image_url  TEXT,
    location   geometry(Point, 4326),
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL
);

CREATE INDEX camera_road_idx ON camera (road);
CREATE INDEX camera_location_idx ON camera USING gist (location);
