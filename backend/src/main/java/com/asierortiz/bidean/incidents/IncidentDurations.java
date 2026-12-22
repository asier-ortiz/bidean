package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.feeds.DatexFeed;
import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.RoadCode;
import java.util.List;
import java.util.Map;
import org.jspecify.annotations.Nullable;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * Typical durations, measured: the live feed is the only source that says when an incident ended (the
 * history has no end dates), so these grow with every incident cleared since ingestion began.
 *
 * <p>What it says is when the publisher withdrew an incident, which is not always when the road
 * cleared: some are withdrawn hours late, several at once (thirteen accidents, breakdowns and
 * obstacles on twelve roads, open six to fourteen hours, went in one publication at 03:58 on 21 Dec
 * 2026). Those fall in the long tail, so only the median is given: a late sweep hardly moves it.
 *
 * <p>Every incident card shows its kind's figure, so every page asks for them, and they move only
 * when an incident clears: answers are kept for a minute rather than sorting every cleared incident
 * again for each visitor.
 *
 * <p>An incident is cleared at the first publication it is missing from, so it ended between the one
 * before, where it was last seen, and that one: ten minutes, as a rule. Across a silence of the feed's
 * (its publisher stopped, or Bidean could not read it) the two are hours apart, and when in them the
 * incident ended is not known: those incidents are left out, not counted as lasting the whole silence.
 */
@Component
class IncidentDurations {

    private static final long SILENCE_SECONDS = DatexFeed.SILENT_AFTER.toSeconds();

    private final JdbcClient jdbc;

    IncidentDurations(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Cacheable("incident-durations")
    public List<TypicalDuration> byType(@Nullable RoadCode road) {
        return jdbc.sql("""
                        SELECT type, count(*) AS n,
                               percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM cleared_at - valid_from)) / 60 AS median
                        FROM incident
                        WHERE status = 'CLEARED' AND cleared_at > valid_from
                          AND extract(epoch FROM cleared_at - last_seen_at) <= :silence %s
                        GROUP BY type
                        ORDER BY n DESC
                        """.formatted(road == null ? "" : "AND road = :road"))
                .params(
                        road == null
                                ? Map.of("silence", SILENCE_SECONDS)
                                : Map.of("silence", SILENCE_SECONDS, "road", road.value()))
                .query((rs, row) -> new TypicalDuration(
                        IncidentType.valueOf(rs.getString("type")), rs.getInt("n"), Math.round(rs.getDouble("median"))))
                .list();
    }

    /**
     * @param incidents how many cleared incidents the figure comes from
     * @param medianMinutes half of them were withdrawn sooner than this, counted from their start
     */
    record TypicalDuration(IncidentType type, int incidents, long medianMinutes) {}
}
