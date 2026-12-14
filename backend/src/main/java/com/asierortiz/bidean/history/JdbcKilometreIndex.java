package com.asierortiz.bidean.history;

import com.asierortiz.bidean.shared.RoadCode;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;
import org.locationtech.jts.geom.Envelope;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.MultiLineString;
import org.locationtech.jts.geom.Point;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Builds the kilometre index from the history in PostGIS and serves it from memory. Only incidents
 * published at a single kilometre count, since a stretch's position could belong to either end, and a
 * kilometre needs two of them to be trusted.
 */
@Component
class JdbcKilometreIndex implements KilometreIndex {

    private static final Logger log = LoggerFactory.getLogger(JdbcKilometreIndex.class);

    /** Identifies the rebuild among PostgreSQL advisory locks. */
    static final long REBUILD_LOCK = 0x6b6d_696e_6465_78L;

    private static final String REBUILD = """
            INSERT INTO kilometre_point (road, km, location, samples)
            SELECT road, CAST(round(km_from) AS integer),
                   ST_SetSRID(ST_MakePoint(percentile_cont(0.5) WITHIN GROUP (ORDER BY ST_X(location)),
                                           percentile_cont(0.5) WITHIN GROUP (ORDER BY ST_Y(location))), 4326),
                   count(*)
            FROM historical_incident
            WHERE road IS NOT NULL AND km_from IS NOT NULL AND location IS NOT NULL
              AND (km_to IS NULL OR abs(km_to - km_from) <= 1)
            GROUP BY road, CAST(round(km_from) AS integer)
            HAVING count(*) >= 2
            """;

    private final JdbcClient jdbc;
    private final AtomicReference<KilometrePoints> points = new AtomicReference<>(KilometrePoints.empty());

    JdbcKilometreIndex(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /**
     * Two imports can finish together (the backfill and the half-hourly one); each rebuild would
     * delete the index and insert it again, and the second would collide with the first's uncommitted
     * rows. A transaction-scoped advisory lock makes them take turns.
     */
    @Transactional
    public void rebuild() {
        jdbc.sql("SELECT pg_advisory_xact_lock(:key)")
                .param("key", REBUILD_LOCK)
                .query(Object.class)
                .single();
        jdbc.sql("DELETE FROM kilometre_point").update();
        int rows = jdbc.sql(REBUILD).update();
        log.info("Kilometre index rebuilt: {} kilometre points", rows);
    }

    @EventListener(ApplicationReadyEvent.class)
    void load() {
        KilometrePoints.Builder builder = KilometrePoints.builder();
        jdbc.sql("SELECT road, km, ST_X(location) AS lon, ST_Y(location) AS lat FROM kilometre_point")
                .query(rs -> {
                    builder.add(
                            new RoadCode(rs.getString("road")),
                            rs.getInt("km"),
                            rs.getDouble("lon"),
                            rs.getDouble("lat"));
                });
        points.set(builder.build());
    }

    int size() {
        return points.get().size();
    }

    @Override
    public Optional<Point> locate(RoadCode road, double km) {
        return points.get().locate(road, km);
    }

    @Override
    public Optional<LineString> trace(RoadCode road, double from, double to) {
        return points.get().trace(road, from, to);
    }

    @Override
    public Optional<Envelope> extent(RoadCode road) {
        return points.get().extent(road);
    }

    @Override
    public Optional<MultiLineString> outline(RoadCode road) {
        return points.get().outline(road);
    }

    @Override
    public List<KilometreLocation> points() {
        return points.get().points();
    }
}
