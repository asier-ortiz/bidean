-- An incident on the slip roads of a junction, which the feed names by the road and the junction's
-- kilometre (GI-20-10-3-1): it belongs to that road, at that kilometre, without being on its carriageway.
ALTER TABLE incident ADD COLUMN junction BOOLEAN NOT NULL DEFAULT FALSE;
