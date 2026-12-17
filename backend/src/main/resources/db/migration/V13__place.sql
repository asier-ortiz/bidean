-- Populated places from OpenStreetMap (© OpenStreetMap contributors, ODbL): cities, towns, villages
-- and hamlets, by name. The nearest to each end of a road's course names the road when its history
-- does not. Replaced as a whole by each monthly import, with the courses.
CREATE TABLE place
(
    name     TEXT                  NOT NULL,
    kind     TEXT                  NOT NULL,
    location geometry(Point, 4326) NOT NULL
);
