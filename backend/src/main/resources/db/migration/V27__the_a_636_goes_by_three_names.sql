-- The autovía between Beasain and Bergara goes by three names. The live feed publishes it as the
-- A-636; OpenStreetMap and the official kilometre posts call it AP-636; the one camera on it is filed
-- under GI-632, the name the road had before. One road, with one set of kilometres: RoadCode reads
-- the other two as the A-636 from now on (RoadNames), and what was stored under them joins it.
UPDATE incident SET road = 'A-636' WHERE road IN ('AP-636', 'GI-632');
UPDATE camera SET road = 'A-636' WHERE road IN ('AP-636', 'GI-632');
UPDATE kilometre_anchor SET road = 'A-636' WHERE road IN ('AP-636', 'GI-632');
UPDATE historical_incident SET road = 'A-636' WHERE road IN ('AP-636', 'GI-632');
-- Rebuilt at startup, from the above and from the official posts, which are read anew then.
DELETE FROM kilometre_point WHERE road IN ('AP-636', 'GI-632');
-- OpenStreetMap maps the road as the AP-636, and the A-636 had no course for want of one under its
-- name: the AP-636's becomes its own. The next monthly import files every way of it under the A-636.
UPDATE road_course SET road = 'A-636'
WHERE road = 'AP-636' AND NOT EXISTS (SELECT 1 FROM road_course WHERE road = 'A-636');
DELETE FROM road_course WHERE road IN ('AP-636', 'GI-632');
