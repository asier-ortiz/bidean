-- Open Data Euskadi publishes two upgraded stretches under their old codes, and one municipality under a
-- name it no longer uses. The imports now rename them as they read them (EuskadiNames); this brings the
-- rows already stored in line, so that each road's cameras, history and live incidents meet on one page:
--   the N-1 before km 404 (Álava, Treviño and Navarre) is the A-1;
--   the A-8 before km 106 (Irun to Galdakao) is the AP-8 toll motorway.
UPDATE historical_incident SET road = 'A-1' WHERE road = 'N-1' AND km_from < 404;
UPDATE historical_incident SET road = 'AP-8' WHERE road = 'A-8' AND km_from < 106;
UPDATE historical_incident SET municipality = 'Etxebarri'
WHERE municipality = 'Etxebarri, Ant S. Esteban-Etxebarri D. E.';

UPDATE camera SET road = 'A-1' WHERE road = 'N-1' AND km < 404;
UPDATE camera SET road = 'AP-8' WHERE road = 'A-8' AND km < 106;

-- The kilometre index follows its records; the rebuild after the next import settles the point at each
-- boundary, which may take records from both roads.
UPDATE kilometre_point SET road = 'A-1' WHERE road = 'N-1' AND km < 404;
UPDATE kilometre_point SET road = 'AP-8' WHERE road = 'A-8' AND km < 106;
