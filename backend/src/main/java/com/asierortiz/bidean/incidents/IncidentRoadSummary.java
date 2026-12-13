package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.shared.RoadCode;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

@Component
class IncidentRoadSummary implements IncidentsByRoad {

    private final JdbcClient jdbc;
    private final Clock clock;

    IncidentRoadSummary(JdbcClient jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Override
    public List<RoadIncidents> summarize() {
        return jdbc.sql("""
                        SELECT road,
                               count(*) FILTER (WHERE status = 'ACTIVE' AND valid_from <= :now) AS active,
                               count(*) FILTER (WHERE status = 'ACTIVE' AND valid_from > :now)  AS upcoming,
                               min(LEAST(km_from, km_to))                                      AS km_min,
                               max(GREATEST(km_from, km_to))                                   AS km_max
                        FROM incident
                        WHERE road IS NOT NULL
                        GROUP BY road
                        """)
                .param("now", OffsetDateTime.ofInstant(clock.instant(), ZoneOffset.UTC))
                .query((rs, row) -> new RoadIncidents(
                        new RoadCode(rs.getString("road")),
                        rs.getInt("active"),
                        rs.getInt("upcoming"),
                        rs.getObject("km_min", Double.class),
                        rs.getObject("km_max", Double.class)))
                .list();
    }
}
