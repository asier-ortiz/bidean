package com.asierortiz.bidean.history;

import com.asierortiz.bidean.shared.RoadCode;
import java.util.List;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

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
                        SELECT h.road, h.incidents, k.km_min, k.km_max
                        FROM (SELECT road, count(*) AS incidents FROM historical_incident
                              WHERE road IS NOT NULL GROUP BY road) h
                        LEFT JOIN (SELECT road, CAST(min(km) AS double precision) AS km_min, CAST(max(km) AS double precision) AS km_max
                                   FROM kilometre_point GROUP BY road) k ON k.road = h.road
                        """)
                .query((rs, row) -> new RoadHistorySummary(
                        new RoadCode(rs.getString("road")),
                        rs.getLong("incidents"),
                        rs.getObject("km_min", Double.class),
                        rs.getObject("km_max", Double.class)))
                .list();
    }
}
