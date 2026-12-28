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
 * Builds the kilometre index in PostGIS and serves it from memory. Three sources place a kilometre,
 * each preferred to the next:
 *
 * <ul>
 *   <li>the official posts ({@link OfficialKilometrePoints}), the IGN's from the DGT: where the post
 *       stands;
 *   <li>the live feed ({@link KilometreAnchors}), where the Traffic Directorate puts that kilometre
 *       when it gives an incident's coordinates: enough on its own;
 *   <li>the history, the median position of the incidents published at that single kilometre (a
 *       stretch's position could belong to either end), trusted from two of them.
 * </ul>
 *
 * <p>A kilometre from the history far from both its neighbours, which lie close together, is left
 * out: a few misplaced incidents would put the road kilometres away.
 *
 * <p>A road's posts are left out when they count its kilometres from somewhere else than the feeds
 * do: the A-3100, once the N-1, keeps the N-1's posts (km 363 to 374) and is published from km 12
 * to 24. Those posts cannot place what the feeds publish, and they would stretch the road over 360 km.
 */
@Component
class JdbcKilometreIndex implements KilometreIndex {

    private static final Logger log = LoggerFactory.getLogger(JdbcKilometreIndex.class);

    /** Identifies the rebuild among PostgreSQL advisory locks. */
    static final long REBUILD_LOCK = 0x6b6d_696e_6465_78L;

    /** Farther than this from both its neighbours, a kilometre is out of place... */
    static final int OUT_OF_PLACE_METRES = 2000;
    /** ...when they are no farther apart than this from each other. */
    static final int NEIGHBOURS_TOGETHER_METRES = 2500;

    /** Posts this far from every kilometre the history knows on the road count from another origin... */
    static final int OTHER_NUMBERING_KM = 30;
    /** ...when the history has at least this many incidents to go by. */
    static final int OTHER_NUMBERING_SAMPLES = 3;

    private static final String REBUILD = """
            INSERT INTO kilometre_point (road, km, location, samples)
            WITH history AS (
                SELECT road, CAST(round(km_from) AS integer) AS km,
                       ST_SetSRID(ST_MakePoint(percentile_cont(0.5) WITHIN GROUP (ORDER BY ST_X(location)),
                                               percentile_cont(0.5) WITHIN GROUP (ORDER BY ST_Y(location))), 4326)
                           AS location,
                       count(*) AS samples
                FROM historical_incident
                WHERE road IS NOT NULL AND km_from IS NOT NULL AND location IS NOT NULL
                  AND (km_to IS NULL OR abs(km_to - km_from) <= 1)
                GROUP BY road, CAST(round(km_from) AS integer)
                HAVING count(*) >= 2
            ), other_numbering AS (
                SELECT o.road
                FROM (SELECT road, min(km) AS km_min, max(km) AS km_max
                      FROM official_kilometre_point GROUP BY road) o
                JOIN (SELECT road, min(km) AS km_min, max(km) AS km_max, sum(samples) AS samples
                      FROM history GROUP BY road) h ON h.road = o.road
                WHERE h.samples >= :numberingSamples
                  AND (h.km_min - o.km_max > :numberingApart OR o.km_min - h.km_max > :numberingApart)
            ), official AS (
                SELECT road, km, location, 1 AS samples FROM official_kilometre_point
                WHERE road NOT IN (SELECT road FROM other_numbering)
            ), feed AS (
                SELECT road, km,
                       ST_SetSRID(ST_MakePoint(percentile_cont(0.5) WITHIN GROUP (ORDER BY ST_X(location)),
                                               percentile_cont(0.5) WITHIN GROUP (ORDER BY ST_Y(location))), 4326)
                           AS location,
                       count(*) AS samples
                FROM kilometre_anchor
                GROUP BY road, km
            ), merged AS (
                SELECT road, km, location, samples, true AS published FROM official
                UNION ALL
                SELECT road, km, location, samples, true FROM feed f
                WHERE NOT EXISTS (SELECT 1 FROM official o WHERE o.road = f.road AND o.km = f.km)
                UNION ALL
                SELECT road, km, location, samples, false FROM history h
                WHERE NOT EXISTS (SELECT 1 FROM official o WHERE o.road = h.road AND o.km = h.km)
                  AND NOT EXISTS (SELECT 1 FROM feed f WHERE f.road = h.road AND f.km = h.km)
            ), placed AS (
                SELECT merged.*,
                       lag(km) OVER road_order AS previous_km, lag(location) OVER road_order AS previous,
                       lead(km) OVER road_order AS next_km, lead(location) OVER road_order AS next
                FROM merged
                WINDOW road_order AS (PARTITION BY road ORDER BY km)
            )
            SELECT road, km, location, samples
            FROM placed
            WHERE published
               OR previous_km IS DISTINCT FROM km - 1
               OR next_km IS DISTINCT FROM km + 1
               OR ST_Distance(previous::geography, location::geography) <= :outOfPlace
               OR ST_Distance(location::geography, next::geography) <= :outOfPlace
               OR ST_Distance(previous::geography, next::geography) > :together
            """;

    private final JdbcClient jdbc;
    private final OfficialKilometrePoints official;
    private final AtomicReference<KilometrePoints> points = new AtomicReference<>(KilometrePoints.empty());

    JdbcKilometreIndex(JdbcClient jdbc, OfficialKilometrePoints official) {
        this.jdbc = jdbc;
        this.official = official;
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
        int rows = jdbc.sql(REBUILD)
                .param("outOfPlace", OUT_OF_PLACE_METRES)
                .param("together", NEIGHBOURS_TOGETHER_METRES)
                .param("numberingApart", OTHER_NUMBERING_KM)
                .param("numberingSamples", OTHER_NUMBERING_SAMPLES)
                .update();
        log.info("Kilometre index rebuilt: {} kilometre points", rows);
    }

    /**
     * At startup, takes in the official posts the application ships, which may be a new edition. In a
     * transaction of its own: {@link #rebuild()} called from here is not called through the proxy, so
     * without one the index was deleted and inserted again in two commits, and the advisory lock that
     * makes rebuilds take turns was let go at once.
     */
    @EventListener(ApplicationReadyEvent.class)
    @Transactional
    void start() {
        official.replace();
        rebuild();
        load();
    }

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
    public Optional<NearestKilometre> kilometreAt(RoadCode road, Point point) {
        return points.get().kilometreAt(road, point);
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
