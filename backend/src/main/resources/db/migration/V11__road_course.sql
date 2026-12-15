-- The course of each road, from OpenStreetMap (© OpenStreetMap contributors, ODbL): its ways with the
-- road's code, merged where nothing else meets them and simplified to a couple of metres. Replaced as
-- a whole by each monthly import.
CREATE TABLE road_course
(
    road        TEXT PRIMARY KEY,
    course      geometry(MultiLineString, 4326) NOT NULL,
    ways        INT                             NOT NULL,
    imported_at TIMESTAMP WITH TIME ZONE        NOT NULL
);
