-- The municipalities of the Basque Country and the ground each covers, from OpenStreetMap
-- (© OpenStreetMap contributors, ODbL): which town an incident or a camera lies in, and which roads
-- run through it. Replaced as a whole by each monthly import.
CREATE TABLE town
(
    slug        TEXT PRIMARY KEY,
    name        TEXT                          NOT NULL,
    -- Its Spanish and Basque names, and the names it had: found under them, ';' between them.
    other_names TEXT                          NOT NULL,
    -- The National Statistics Institute's code; its first two digits are the province's.
    ine_code    TEXT                          NOT NULL UNIQUE,
    population  INT,
    area        geometry(MultiPolygon, 4326)  NOT NULL,
    imported_at TIMESTAMP WITH TIME ZONE      NOT NULL
);
