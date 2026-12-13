package com.asierortiz.bidean.history;

import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.RoadCode;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.TreeMap;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.io.ParseException;
import org.locationtech.jts.io.WKBReader;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;

/**
 * What the history says, as SQL over PostGIS. Days, hours and weekdays are Basque local time. Results
 * are cached briefly, one cache per query: two queries without parameters would share a key.
 */
@Service
class HistoryStatistics {

    /** Cells of the hexagon grid, in metres: about the length of a motorway junction's area of influence. */
    static final int HEXAGON_SIZE_M = 2_500;

    private static final String LOCAL_TIME = "(started_at AT TIME ZONE 'Europe/Madrid')";

    private final JdbcClient jdbc;

    HistoryStatistics(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Days with no incident for a week or more are gaps in the publication, not quiet weeks. */
    @Cacheable("history-coverage")
    public Coverage coverage() {
        record Totals(@Nullable LocalDate first, @Nullable LocalDate last, long incidents) {}
        Totals totals = jdbc.sql("SELECT CAST(min(" + LOCAL_TIME + ") AS date) AS first, CAST(max(" + LOCAL_TIME
                        + ") AS date) AS last, count(*) AS incidents FROM historical_incident")
                .query((rs, row) -> new Totals(
                        rs.getObject("first", LocalDate.class),
                        rs.getObject("last", LocalDate.class),
                        rs.getLong("incidents")))
                .single();
        List<Gap> gaps = jdbc.sql("""
                        WITH days AS (
                            SELECT CAST(%s AS date) AS day FROM historical_incident GROUP BY 1
                        ), bounds AS (
                            SELECT min(day) AS first, max(day) AS last FROM days
                        ), empty AS (
                            SELECT CAST(d AS date) AS day
                            FROM bounds, generate_series(bounds.first, bounds.last, interval '1 day') d
                            WHERE CAST(d AS date) NOT IN (SELECT day FROM days)
                        ), runs AS (
                            SELECT day, day - CAST(row_number() OVER (ORDER BY day) AS integer) AS run FROM empty
                        )
                        SELECT min(day) AS gap_from, max(day) AS gap_to, count(*) AS days
                        FROM runs GROUP BY run HAVING count(*) >= 7 ORDER BY 1
                        """.formatted(LOCAL_TIME))
                .query((rs, row) -> new Gap(
                        rs.getObject("gap_from", LocalDate.class),
                        rs.getObject("gap_to", LocalDate.class),
                        rs.getInt("days")))
                .list();
        return new Coverage(totals.first(), totals.last(), totals.incidents(), gaps);
    }

    @Cacheable("history-road")
    public RoadHistory road(RoadCode road, Period period) {
        String where = " WHERE road = :road AND started_at >= :from AND started_at < :to";
        Map<Integer, Map<IncidentType, Integer>> byKm = new TreeMap<>();
        jdbc.sql("SELECT CAST(floor(km_from) AS integer) AS km, type, count(*) AS n FROM historical_incident" + where
                        + " AND km_from IS NOT NULL GROUP BY 1, 2")
                .params(params(period))
                .param("road", road.value())
                .query(rs -> {
                    byKm.computeIfAbsent(rs.getInt("km"), any -> new EnumMap<>(IncidentType.class))
                            .put(IncidentType.valueOf(rs.getString("type")), rs.getInt("n"));
                });
        List<KmCount> kilometres = byKm.entrySet().stream()
                .map(entry -> KmCount.of(entry.getKey(), entry.getValue()))
                .toList();
        return new RoadHistory(
                road.value(),
                period.from(),
                period.to(),
                byType(where, period, road),
                kilometres,
                matrix(where, period, road, null),
                months(where, period, road));
    }

    @Cacheable("history-overview")
    public Overview overview(Period period, @Nullable IncidentType type) {
        String where = " WHERE started_at >= :from AND started_at < :to" + (type == null ? "" : " AND type = :type");
        List<DayCount> days = jdbc.sql("SELECT CAST(" + LOCAL_TIME
                        + " AS date) AS day, count(*) AS n FROM historical_incident" + where + " GROUP BY 1 ORDER BY 1")
                .params(params(period, type))
                .query((rs, row) -> new DayCount(rs.getObject("day", LocalDate.class), rs.getInt("n")))
                .list();
        List<RoadCount> roads = jdbc.sql("SELECT road, count(*) AS n FROM historical_incident" + where
                        + " AND road IS NOT NULL GROUP BY road ORDER BY n DESC, road LIMIT 12")
                .params(params(period, type))
                .query((rs, row) -> new RoadCount(rs.getString("road"), rs.getInt("n")))
                .list();
        String allTypes = " WHERE started_at >= :from AND started_at < :to";
        return new Overview(
                period.from(),
                period.to(),
                byType(allTypes, period, null),
                days,
                matrix(where, period, null, type),
                roads);
    }

    @Cacheable("history-hexagons")
    public List<Hexagon> hexagons(Period period, @Nullable IncidentType type) {
        WKBReader wkb = new WKBReader();
        return jdbc.sql("""
                        WITH grid AS (
                            SELECT (ST_HexagonGrid(:size, ST_Transform(ST_MakeEnvelope(-3.6, 42.3, -1.6, 43.6, 4326), 25830))).*
                        )
                        SELECT ST_AsBinary(ST_Transform(grid.geom, 4326)) AS cell, count(*) AS n
                        FROM grid
                        JOIN historical_incident h ON ST_Intersects(h.location_utm, grid.geom)
                        WHERE h.started_at >= :from AND h.started_at < :to %s
                        GROUP BY grid.geom
                        """.formatted(type == null ? "" : "AND h.type = :type"))
                .params(params(period, type))
                .param("size", HEXAGON_SIZE_M)
                .query((rs, row) -> new Hexagon(read(wkb, rs.getBytes("cell")), rs.getInt("n")))
                .list();
    }

    private Map<IncidentType, Integer> byType(String where, Period period, @Nullable RoadCode road) {
        Map<IncidentType, Integer> counts = new EnumMap<>(IncidentType.class);
        var spec = jdbc.sql("SELECT type, count(*) AS n FROM historical_incident" + where + " GROUP BY type")
                .params(params(period));
        if (road != null) {
            spec = spec.param("road", road.value());
        }
        spec.query(rs -> {
            counts.put(IncidentType.valueOf(rs.getString("type")), rs.getInt("n"));
        });
        return counts;
    }

    /** Weekday (1 Monday … 7 Sunday) by hour; roadworks left out unless asked for, as they are planned. */
    private List<HourCount> matrix(String where, Period period, @Nullable RoadCode road, @Nullable IncidentType type) {
        String filter = type == null ? " AND type <> 'ROADWORKS'" : "";
        var spec = jdbc.sql("SELECT CAST(extract(isodow FROM " + LOCAL_TIME + ") AS integer) AS weekday,"
                        + " CAST(extract(hour FROM " + LOCAL_TIME + ") AS integer) AS hour, count(*) AS n"
                        + " FROM historical_incident" + where + filter + " GROUP BY 1, 2 ORDER BY 1, 2")
                .params(params(period, type));
        if (road != null) {
            spec = spec.param("road", road.value());
        }
        return spec.query((rs, row) -> new HourCount(rs.getInt("weekday"), rs.getInt("hour"), rs.getInt("n")))
                .list();
    }

    private List<MonthCount> months(String where, Period period, RoadCode road) {
        return jdbc.sql("SELECT to_char(" + LOCAL_TIME + ", 'YYYY-MM') AS month, count(*) AS n,"
                        + " count(*) FILTER (WHERE type = 'ACCIDENT') AS accidents"
                        + " FROM historical_incident" + where + " GROUP BY 1 ORDER BY 1")
                .params(params(period))
                .param("road", road.value())
                .query((rs, row) -> new MonthCount(rs.getString("month"), rs.getInt("n"), rs.getInt("accidents")))
                .list();
    }

    private static Map<String, Object> params(Period period) {
        return Map.of("from", period.start(), "to", period.end());
    }

    private static Map<String, Object> params(Period period, @Nullable IncidentType type) {
        Map<String, Object> params = new java.util.HashMap<>(params(period));
        if (type != null) {
            params.put("type", type.name());
        }
        return params;
    }

    private static Geometry read(WKBReader wkb, byte[] bytes) {
        try {
            Geometry geometry = wkb.read(bytes);
            geometry.setSRID(4326);
            return geometry;
        } catch (ParseException e) {
            throw new IllegalStateException("PostGIS returned an unreadable hexagon", e);
        }
    }

    /** Days from {@code from} to {@code to}, both included, in Basque local time. */
    record Period(LocalDate from, LocalDate to) {

        OffsetDateTime start() {
            return from.atStartOfDay(HistoryImports.BASQUE_TIME)
                    .toOffsetDateTime()
                    .withOffsetSameInstant(ZoneOffset.UTC);
        }

        OffsetDateTime end() {
            return to.plusDays(1)
                    .atStartOfDay(HistoryImports.BASQUE_TIME)
                    .toOffsetDateTime()
                    .withOffsetSameInstant(ZoneOffset.UTC);
        }
    }

    /** @param gaps runs of a week or more without a single incident published */
    record Coverage(@Nullable LocalDate firstDay, @Nullable LocalDate lastDay, long incidents, List<Gap> gaps) {}

    record Gap(LocalDate from, LocalDate to, int days) {}

    record RoadHistory(
            String road,
            LocalDate from,
            LocalDate to,
            Map<IncidentType, Integer> byType,
            List<KmCount> kilometres,
            List<HourCount> hours,
            List<MonthCount> months) {}

    /** Incidents that started at this kilometre (from {@code km} to {@code km + 1}). */
    record KmCount(int km, int accidents, int breakdowns, int obstructions, int roadworks, int other) {

        static KmCount of(int km, Map<IncidentType, Integer> counts) {
            int known = 0;
            for (IncidentType type : List.of(
                    IncidentType.ACCIDENT, IncidentType.BREAKDOWN, IncidentType.OBSTRUCTION, IncidentType.ROADWORKS)) {
                known += counts.getOrDefault(type, 0);
            }
            int total = counts.values().stream().mapToInt(Integer::intValue).sum();
            return new KmCount(
                    km,
                    counts.getOrDefault(IncidentType.ACCIDENT, 0),
                    counts.getOrDefault(IncidentType.BREAKDOWN, 0),
                    counts.getOrDefault(IncidentType.OBSTRUCTION, 0),
                    counts.getOrDefault(IncidentType.ROADWORKS, 0),
                    total - known);
        }
    }

    /** @param weekday 1 Monday … 7 Sunday */
    record HourCount(int weekday, int hour, int count) {}

    /** @param month {@code YYYY-MM} */
    record MonthCount(String month, int incidents, int accidents) {}

    record DayCount(LocalDate day, int count) {}

    record RoadCount(String road, int count) {}

    record Overview(
            LocalDate from,
            LocalDate to,
            Map<IncidentType, Integer> byType,
            List<DayCount> days,
            List<HourCount> hours,
            List<RoadCount> roads) {}

    record Hexagon(Geometry cell, int count) {}
}
