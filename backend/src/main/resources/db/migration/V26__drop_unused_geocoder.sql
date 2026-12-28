-- The database images' own start-up script installs PostGIS's geocoder for addresses in the United
-- States, which Bidean never used. PostGIS 3.7 no longer ships it, so a database that still names it
-- cannot be put back from a copy into the image a server runs: pg_restore stops at an extension that
-- is not there. Its schema, tiger, stays behind, empty.
DROP EXTENSION IF EXISTS postgis_tiger_geocoder;
