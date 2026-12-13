-- The last outcome of reading each external feed, behind the "updated N minutes ago" indicator.
CREATE TABLE feed_status
(
    feed                 TEXT PRIMARY KEY,
    last_success_at      TIMESTAMP WITH TIME ZONE,
    published_at         TIMESTAMP WITH TIME ZONE,
    last_failure_at      TIMESTAMP WITH TIME ZONE,
    last_error           VARCHAR(500),
    consecutive_failures INT NOT NULL DEFAULT 0
);
