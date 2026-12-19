-- The imports from OpenStreetMap (road courses, municipalities) are shown with the feeds' health from
-- now on. Where one has already run, its date is carried over: without it the import would count as
-- never done until the next one, a month away.
INSERT INTO feed_status (feed, last_success_at)
SELECT 'OSM_ROADS', max(imported_at)
FROM road_course
HAVING max(imported_at) IS NOT NULL;

INSERT INTO feed_status (feed, last_success_at)
SELECT 'OSM_TOWNS', max(imported_at)
FROM town
HAVING max(imported_at) IS NOT NULL;
