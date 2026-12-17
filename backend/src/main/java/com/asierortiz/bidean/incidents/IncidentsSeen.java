package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.RoadCode;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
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

    /** The local time an incident began, in the Basque Country: what "on a Friday at six" goes by. */
    private static final String LOCAL_START = "(valid_from AT TIME ZONE 'Europe/Madrid')";

    Seen on(RoadCode road, Instant now) {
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
                since,
                byType.values().stream().mapToLong(Long::longValue).sum(),
                byType,
                kilometres(road, now),
                hours(road, now));
    }

    /** Where on the road: what has begun, by the kilometre it began at and by kind. */
    private List<SeenKm> kilometres(RoadCode road, Instant now) {
        Map<Integer, Map<IncidentType, Integer>> byKm = new TreeMap<>();
        jdbc.sql("""
                        SELECT CAST(floor(km_from) AS integer) AS km, type, count(*) AS n
                        FROM incident
                        WHERE road = :road AND km_from IS NOT NULL AND valid_from <= :now
                        GROUP BY 1, 2
                        """)
                .param("road", road.value())
                .param("now", OffsetDateTime.ofInstant(now, ZoneOffset.UTC))
                .query(rs -> {
                    byKm.computeIfAbsent(rs.getInt("km"), any -> new EnumMap<>(IncidentType.class))
                            .put(IncidentType.valueOf(rs.getString("type")), rs.getInt("n"));
                });
        return byKm.entrySet().stream()
                .map(entry -> SeenKm.of(entry.getKey(), entry.getValue()))
                .toList();
    }

    /** When: what has begun, by weekday and hour. Roadworks are left out, as they are planned. */
    private List<SeenHour> hours(RoadCode road, Instant now) {
        return jdbc.sql("SELECT CAST(extract(isodow FROM " + LOCAL_START + ") AS integer) AS weekday,"
                        + " CAST(extract(hour FROM " + LOCAL_START + ") AS integer) AS hour, count(*) AS n"
                        + " FROM incident WHERE road = :road AND type <> 'ROADWORKS' AND valid_from <= :now"
                        + " GROUP BY 1, 2 ORDER BY 1, 2")
                .param("road", road.value())
                .param("now", OffsetDateTime.ofInstant(now, ZoneOffset.UTC))
                .query((rs, row) -> new SeenHour(rs.getInt("weekday"), rs.getInt("hour"), rs.getInt("n")))
                .list();
    }

    /**
     * @param since when the live feed began to be watched; null before the first incident
     * @param incidents every incident seen on the road since then, in force or cleared
     * @param byType the same, by type; a type with none is absent
     * @param kilometres those that have begun, by the kilometre they began at
     * @param hours those that have begun, roadworks apart, by weekday and hour
     */
    record Seen(
            @Nullable Instant since,
            long incidents,
            Map<IncidentType, Long> byType,
            List<SeenKm> kilometres,
            List<SeenHour> hours) {}

    /**
     * Incidents that began at this kilometre (from {@code km} to {@code km + 1}), as the history counts
     * them for the roads it holds.
     */
    record SeenKm(int km, int accidents, int breakdowns, int obstructions, int roadworks, int other) {

        static SeenKm of(int km, Map<IncidentType, Integer> counts) {
            int accidents = counts.getOrDefault(IncidentType.ACCIDENT, 0);
            int breakdowns = counts.getOrDefault(IncidentType.BREAKDOWN, 0);
            int obstructions = counts.getOrDefault(IncidentType.OBSTRUCTION, 0);
            int roadworks = counts.getOrDefault(IncidentType.ROADWORKS, 0);
            int total = counts.values().stream().mapToInt(Integer::intValue).sum();
            return new SeenKm(
                    km,
                    accidents,
                    breakdowns,
                    obstructions,
                    roadworks,
                    total - accidents - breakdowns - obstructions - roadworks);
        }
    }

    /** @param weekday 1 Monday … 7 Sunday */
    record SeenHour(int weekday, int hour, int count) {}
}
