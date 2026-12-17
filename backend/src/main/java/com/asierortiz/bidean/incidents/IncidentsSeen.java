package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.RoadCode;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.util.EnumMap;
import java.util.Map;
import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * What the live feed has published on a road since it has been watched: Bidean's own record, which
 * holds the roads the Traffic Directorate's history leaves out (the AP-8, the GI-20, the BI-30…).
 */
@Component
class IncidentsSeen {

    private final JdbcClient jdbc;

    IncidentsSeen(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    Seen on(RoadCode road) {
        Map<IncidentType, Long> byType = new EnumMap<>(IncidentType.class);
        jdbc.sql("SELECT type, count(*) AS n FROM incident WHERE road = :road GROUP BY type")
                .param("road", road.value())
                .query(rs -> {
                    byType.put(IncidentType.valueOf(rs.getString("type")), rs.getLong("n"));
                });
        Instant since = jdbc.sql("SELECT min(first_seen_at) FROM incident")
                .query(OffsetDateTime.class)
                .optional()
                .map(OffsetDateTime::toInstant)
                .orElse(null);
        return new Seen(
                since, byType.values().stream().mapToLong(Long::longValue).sum(), byType);
    }

    /**
     * @param since when the live feed began to be watched; null before the first incident
     * @param incidents every incident seen on the road since then, in force or cleared
     * @param byType the same, by type; a type with none is absent
     */
    record Seen(@Nullable Instant since, long incidents, Map<IncidentType, Long> byType) {}
}
