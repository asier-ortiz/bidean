-- The official kilometre posts of the Basque Country's roads: the IGN's transport networks (IGR-RT),
-- posts supplied by the DGT (© Instituto Geográfico Nacional, CC BY 4.0). Loaded at startup from
-- kilometres/ign-kilometre-posts.csv, which `make kilometre-posts` regenerates from the CNIG's files.
-- The kilometre index prefers them to everything else.
CREATE TABLE official_kilometre_point
(
    road     TEXT                  NOT NULL,
    km       INT                   NOT NULL,
    location geometry(Point, 4326) NOT NULL,
    PRIMARY KEY (road, km)
);
