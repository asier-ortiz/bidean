-- Anonymous Web Push subscriptions. The token that manages one is only ever stored hashed; the
-- alerts (which trips, which days and hours) are kept as JSON, read and written whole.
CREATE TABLE push_subscription
(
    id             UUID PRIMARY KEY,
    endpoint       TEXT                     NOT NULL UNIQUE,
    p256dh         TEXT                     NOT NULL,
    auth           TEXT                     NOT NULL,
    token_hash     TEXT                     NOT NULL,
    lang           TEXT                     NOT NULL,
    alerts         JSONB                    NOT NULL,
    created_at     TIMESTAMP WITH TIME ZONE NOT NULL,
    updated_at     TIMESTAMP WITH TIME ZONE NOT NULL,
    last_sent_at   TIMESTAMP WITH TIME ZONE,
    failures       INT                      NOT NULL DEFAULT 0
);

-- One notification per subscription, incident and kind: the same incident is never announced twice.
CREATE TABLE push_delivery
(
    subscription_id UUID                     NOT NULL REFERENCES push_subscription ON DELETE CASCADE,
    incident_id     TEXT                     NOT NULL,
    kind            TEXT                     NOT NULL,
    sent_at         TIMESTAMP WITH TIME ZONE NOT NULL,
    PRIMARY KEY (subscription_id, incident_id, kind),
    CONSTRAINT push_delivery_kind_check CHECK (kind IN ('OPENED', 'CLEARED'))
);

CREATE INDEX push_delivery_sent ON push_delivery (sent_at);

-- The server's VAPID key pair when none is configured: generated once, so subscriptions survive restarts.
CREATE TABLE vapid_key
(
    id          INT PRIMARY KEY,
    public_key  TEXT                     NOT NULL,
    private_key TEXT                     NOT NULL,
    created_at  TIMESTAMP WITH TIME ZONE NOT NULL,
    CONSTRAINT vapid_key_single CHECK (id = 1)
);
