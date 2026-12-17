-- The live feed published Etxebarri (Bizkaia) under its long official name, which the history and
-- the reader of the feed now both write as Etxebarri.
UPDATE incident
SET municipality = 'Etxebarri'
WHERE municipality = 'Etxebarri, Ant S. Esteban-Etxebarri D. E.';
