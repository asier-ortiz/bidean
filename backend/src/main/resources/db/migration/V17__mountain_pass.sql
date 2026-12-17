-- The latest state of each mountain pass, from the Traffic Directorate's bulletin on Open Data Euskadi,
-- replaced whole at each import. One row per pass: the bulletin lists some twice, one per direction,
-- and those are merged under the pass's name, at the more restrictive state.
CREATE TABLE mountain_pass
(
    id          TEXT PRIMARY KEY,
    name        TEXT,
    road        TEXT,
    direction   TEXT,
    cause       TEXT,
    cars        TEXT                  NOT NULL,
    lorries     TEXT                  NOT NULL,
    articulated TEXT                  NOT NULL,
    level       TEXT                  NOT NULL,
    reported_at TIMESTAMPTZ           NOT NULL,
    location    geometry(Point, 4326) NOT NULL
);
