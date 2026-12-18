-- Euskalmet's weather warnings that matter on the road, for today and the two days after, replaced
-- whole at each reading: one row for each zone, day and cause.
CREATE TABLE weather_warning
(
    id        TEXT PRIMARY KEY,
    zone      TEXT        NOT NULL,
    day       DATE        NOT NULL,
    severity  TEXT        NOT NULL,
    cause     TEXT        NOT NULL,
    text_es   TEXT,
    text_eu   TEXT,
    issued_at TIMESTAMPTZ NOT NULL
);

-- When they were last read: with no warning in force the table above is empty, and that is only
-- worth saying if it was read not long ago.
CREATE TABLE weather_warning_reading
(
    id      INTEGER PRIMARY KEY CHECK (id = 1),
    read_at TIMESTAMPTZ NOT NULL
);
