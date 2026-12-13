-- The incident history of the Basque Traffic Directorate (Open Data Euskadi, source 1), imported by
-- the history job. Keyed by the publisher's id, so importing a day twice updates rather than duplicates.
CREATE TABLE historical_incident
(
    source_id     SMALLINT                 NOT NULL,
    incidence_id  TEXT                     NOT NULL,
    type          TEXT                     NOT NULL,
    raw_type      TEXT,
    cause         TEXT,
    level         TEXT,
    road          TEXT,
    km_from       DOUBLE PRECISION,
    km_to         DOUBLE PRECISION,
    direction     TEXT,
    municipality  TEXT,
    province      TEXT,
    started_at    TIMESTAMP WITH TIME ZONE NOT NULL,
    location      geometry(Point, 4326),
    -- The same point in metres (ETRS89 / UTM 30N), for the hexagon grid of the statistics.
    location_utm  geometry(Point, 25830) GENERATED ALWAYS AS (ST_Transform(location, 25830)) STORED,
    imported_at   TIMESTAMP WITH TIME ZONE NOT NULL,
    PRIMARY KEY (source_id, incidence_id)
);

CREATE INDEX historical_incident_road_started ON historical_incident (road, started_at);
CREATE INDEX historical_incident_started ON historical_incident (started_at);
CREATE INDEX historical_incident_location_utm ON historical_incident USING gist (location_utm);

-- Where each kilometre point of each road is: the median position of the incidents published at that
-- kilometre. Rebuilt after every import.
CREATE TABLE kilometre_point
(
    road     TEXT                  NOT NULL,
    km       INT                   NOT NULL,
    location geometry(Point, 4326) NOT NULL,
    samples  INT                   NOT NULL,
    PRIMARY KEY (road, km)
);
