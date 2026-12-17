-- The Txorierri corridor was the N-637 and is the BI-30. Both names are still published: the live
-- feed says BI-30 and, now and then, N-637, and the Provincial Council of Bizkaia files its cameras
-- under N-637. RoadCode reads both as the BI-30 from now on; what was stored under the old name
-- joins it, so that the road is one, with its cameras.
UPDATE incident SET road = 'BI-30' WHERE road = 'N-637';
UPDATE camera SET road = 'BI-30' WHERE road = 'N-637';
UPDATE kilometre_anchor SET road = 'BI-30' WHERE road = 'N-637';
UPDATE historical_incident SET road = 'BI-30' WHERE road = 'N-637';
-- Rebuilt from the above at startup, and at the next monthly import.
DELETE FROM kilometre_point WHERE road = 'N-637';
DELETE FROM road_course WHERE road = 'N-637';
