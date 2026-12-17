-- The A-8 between Larraskitu (km 115) and Trapaga (km 126.5) is officially the BI-10, and the live feed
-- publishes that stretch under both names. It is one carriageway with the A-8's kilometres, cameras and
-- history: RoadCode reads BI-10 as the A-8 from now on (RoadNames), and what was stored as BI-10 joins it.
UPDATE incident SET road = 'A-8' WHERE road = 'BI-10';
UPDATE camera SET road = 'A-8' WHERE road = 'BI-10';
UPDATE kilometre_anchor SET road = 'A-8' WHERE road = 'BI-10';
UPDATE historical_incident SET road = 'A-8' WHERE road = 'BI-10';
-- Rebuilt from the above at startup.
DELETE FROM kilometre_point WHERE road = 'BI-10';
-- OpenStreetMap maps the stretch as the BI-10, which leaves a gap in the A-8's course: the two are
-- joined, as the next monthly import will import them.
UPDATE road_course a
SET course = ST_Multi(ST_LineMerge(ST_Collect(a.course, b.course))), ways = a.ways + b.ways
FROM road_course b
WHERE a.road = 'A-8' AND b.road = 'BI-10';
UPDATE road_course SET road = 'A-8'
WHERE road = 'BI-10' AND NOT EXISTS (SELECT 1 FROM road_course WHERE road = 'A-8');
DELETE FROM road_course WHERE road = 'BI-10';
