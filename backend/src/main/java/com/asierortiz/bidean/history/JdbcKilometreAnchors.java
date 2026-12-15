package com.asierortiz.bidean.history;

import com.asierortiz.bidean.shared.RoadCode;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import org.locationtech.jts.geom.Point;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Keeps the feed's kilometre points in the database, for the next rebuild of the index to take in. */
@Component
class JdbcKilometreAnchors implements KilometreAnchors {

    /** How near a whole kilometre a published one must be to stand for it: 50 metres. */
    static final double WHOLE_KM_LEEWAY = 0.05;

    private static final String UPSERT = """
            INSERT INTO kilometre_anchor (incident_id, road, km, location, seen_at)
            VALUES (:incident, :road, :km, ST_SetSRID(ST_MakePoint(:x, :y), 4326), :seenAt)
            ON CONFLICT (incident_id, km) DO UPDATE SET
                road = EXCLUDED.road, location = EXCLUDED.location, seen_at = EXCLUDED.seen_at
            """;

    private final JdbcClient jdbc;

    JdbcKilometreAnchors(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void record(String incident, RoadCode road, double km, Point location, Instant seenAt) {
        long whole = Math.round(km);
        if (whole < 0 || Math.abs(km - whole) > WHOLE_KM_LEEWAY || location.isEmpty()) {
            return;
        }
        jdbc.sql(UPSERT)
                .param("incident", incident)
                .param("road", road.value())
                .param("km", (int) whole)
                .param("x", location.getX())
                .param("y", location.getY())
                .param("seenAt", OffsetDateTime.ofInstant(seenAt, ZoneOffset.UTC))
                .update();
    }
}
