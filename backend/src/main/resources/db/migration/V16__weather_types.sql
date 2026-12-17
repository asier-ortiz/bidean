-- The weather was two things it is not, and missed one it is.
--
-- DATEX's non-weather road conditions (fuel, oil or mud on the road) are hazards on the road, as the
-- history's "Seguridad vial" files them: obstructions, not the weather. And Open Data Euskadi's
-- "Meteorológica" incidents (water, snow and ice, fog, wind) are the weather, not "other".
UPDATE incident
SET type = 'OBSTRUCTION'
WHERE type = 'WEATHER'
  AND detail IN ('dieselOnRoad', 'leavesOnRoad', 'looseChippings', 'looseSandOnRoad', 'mudOnRoad', 'oilOnRoad',
                 'petrolOnRoadway', 'roadSurfaceInPoorCondition');

UPDATE historical_incident
SET type = 'WEATHER'
WHERE raw_type = 'Meteorológica';
