-- A browser told of an incident while the road was open is told once more if it comes to close it:
-- a third kind of notification per subscription and incident.
ALTER TABLE push_delivery
    DROP CONSTRAINT push_delivery_kind_check;
ALTER TABLE push_delivery
    ADD CONSTRAINT push_delivery_kind_check CHECK (kind IN ('OPENED', 'CLOSED', 'CLEARED'));

-- Until now a road found closed was told of as 'OPENED' too. So that none of those is told of again
-- as closed, what has been told of counts as told both ways.
INSERT INTO push_delivery (subscription_id, incident_id, kind, sent_at)
SELECT subscription_id, incident_id, 'CLOSED', sent_at
FROM push_delivery
WHERE kind = 'OPENED';

-- Every look at the roads asks what has been told of the incidents in force, whoever was told.
CREATE INDEX push_delivery_incident ON push_delivery (incident_id);
