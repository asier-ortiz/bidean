package com.asierortiz.bidean.history;

import com.asierortiz.bidean.shared.RoadCode;
import java.sql.Array;
import java.sql.SQLException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.jspecify.annotations.Nullable;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * A road's municipalities are placed at the median kilometre of the incidents recorded in them. One
 * needs a few incidents and a share of the road's, or many of them on a busy road: a wrong kilometre or
 * municipality now and then would otherwise put a town on the wrong road, or at the wrong end of it.
 */
@Component
class JdbcHistoryByRoad implements HistoryByRoad {

    private final JdbcClient jdbc;

    JdbcHistoryByRoad(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    @Cacheable("history-roads")
    public List<RoadHistorySummary> summarize() {
        return jdbc.sql("""
                        WITH towns AS (
                            SELECT road, municipality, count(*) AS incidents,
                                   percentile_cont(0.5) WITHIN GROUP (ORDER BY km_from) AS km,
                                   sum(count(*)) OVER (PARTITION BY road) AS road_incidents
                            FROM historical_incident
                            WHERE road IS NOT NULL AND municipality IS NOT NULL AND km_from IS NOT NULL
                            GROUP BY road, municipality)
                        SELECT h.road, h.incidents, k.km_min, k.km_max, t.towns, t.first_km, t.last_km
                        FROM (SELECT road, count(*) AS incidents FROM historical_incident
                              WHERE road IS NOT NULL GROUP BY road) h
                        LEFT JOIN (SELECT road, CAST(min(km) AS double precision) AS km_min, CAST(max(km) AS double precision) AS km_max
                                   FROM kilometre_point GROUP BY road) k ON k.road = h.road
                        LEFT JOIN (SELECT road, array_agg(municipality ORDER BY km, municipality) AS towns,
                                          min(km) AS first_km, max(km) AS last_km
                                   FROM towns
                                   WHERE incidents >= 3 AND (incidents >= 0.02 * road_incidents OR incidents >= 50)
                                   GROUP BY road) t ON t.road = h.road
                        """)
                .query((rs, row) -> new RoadHistorySummary(
                        new RoadCode(rs.getString("road")),
                        rs.getLong("incidents"),
                        rs.getObject("km_min", Double.class),
                        rs.getObject("km_max", Double.class),
                        towns(rs.getArray("towns")),
                        rs.getObject("first_km", Double.class),
                        rs.getObject("last_km", Double.class)))
                .list();
    }

    @Override
    @Cacheable("history-roads")
    public Map<RoadCode, Long> startedSince(Instant since) {
        Map<RoadCode, Long> counts = new HashMap<>();
        jdbc.sql("""
                        SELECT road, count(*) AS n FROM historical_incident
                        WHERE road IS NOT NULL AND started_at >= :since
                        GROUP BY road
                        """)
                .param("since", OffsetDateTime.ofInstant(since, ZoneOffset.UTC))
                .query(rs -> {
                    counts.put(new RoadCode(rs.getString("road")), rs.getLong("n"));
                });
        return Map.copyOf(counts);
    }

    private static List<String> towns(@Nullable Array towns) throws SQLException {
        return towns == null ? List.of() : List.of((String[]) towns.getArray());
    }
}
