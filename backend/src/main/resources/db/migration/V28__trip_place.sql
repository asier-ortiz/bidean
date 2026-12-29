-- The places a drive may start or end at that are no place of their own: the districts of cities and
-- towns as OpenStreetMap maps them (© OpenStreetMap contributors, ODbL), suburbs, quarters and
-- neighbourhoods, by name. Kept apart from the cities, towns, villages and hamlets of the table
-- place, which name the roads' ends: these name none, and a version from before them reads that
-- table and knows nothing of this one. Replaced as a whole by each monthly import, with the places.
CREATE TABLE trip_place
(
    name        TEXT                  NOT NULL,
    kind        TEXT                  NOT NULL,
    location    geometry(Point, 4326) NOT NULL,
    other_names TEXT                  NOT NULL DEFAULT ''
);

-- What else a place is or was called, to search it by: its Spanish and Basque names where the one it
-- goes by is neither or only one of them (Casco Viejo for Zazpikaleak), and others it has or had,
-- parted by semicolons as a municipality's are. With a default, so that a version from before the
-- column goes on writing the table.
ALTER TABLE place
    ADD COLUMN other_names TEXT NOT NULL DEFAULT '';
