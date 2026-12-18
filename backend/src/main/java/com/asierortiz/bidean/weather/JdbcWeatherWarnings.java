package com.asierortiz.bidean.weather;

import java.time.Instant;
import java.time.LocalDate;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
class JdbcWeatherWarnings {

    /** The most serious first, then the soonest, then by zone. */
    static final Comparator<WeatherWarning> BY_SEVERITY = Comparator.comparing(WeatherWarning::severity)
            .reversed()
            .thenComparing(WeatherWarning::day)
            .thenComparing(WeatherWarning::zone)
            .thenComparing(WeatherWarning::cause);

    private final JdbcClient jdbc;

    JdbcWeatherWarnings(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Replaces every warning with those of the latest reading, and remembers when it was. */
    @Transactional
    void replace(List<WeatherWarning> warnings, Instant readAt) {
        jdbc.sql("DELETE FROM weather_warning").update();
        for (WeatherWarning warning : warnings) {
            jdbc.sql("""
                            INSERT INTO weather_warning (id, zone, day, severity, cause, text_es, text_eu, issued_at)
                            VALUES (:id, :zone, :day, :severity, :cause, :spanish, :basque, :issuedAt)
                            """)
                    .param("id", warning.id())
                    .param("zone", warning.zone().name())
                    .param("day", warning.day())
                    .param("severity", warning.severity().name())
                    .param("cause", warning.cause().name())
                    .param("spanish", warning.spanish())
                    .param("basque", warning.basque())
                    .param("issuedAt", OffsetDateTime.ofInstant(warning.issuedAt(), ZoneOffset.UTC))
                    .update();
        }
        jdbc.sql("""
                        INSERT INTO weather_warning_reading (id, read_at) VALUES (1, :readAt)
                        ON CONFLICT (id) DO UPDATE SET read_at = EXCLUDED.read_at
                        """)
                .param("readAt", OffsetDateTime.ofInstant(readAt, ZoneOffset.UTC))
                .update();
    }

    /** When the warnings were last read; empty before the first reading. */
    Optional<Instant> readAt() {
        return jdbc.sql("SELECT read_at FROM weather_warning_reading WHERE id = 1")
                .query(OffsetDateTime.class)
                .optional()
                .map(OffsetDateTime::toInstant);
    }

    /** The warnings for a day and those after it, the most serious first. */
    List<WeatherWarning> from(LocalDate day) {
        return jdbc
                .sql("""
                        SELECT zone, day, severity, cause, text_es, text_eu, issued_at
                        FROM weather_warning
                        WHERE day >= :day
                        """)
                .param("day", day)
                .query((rs, row) -> WeatherWarning.of(
                        WarningZone.valueOf(rs.getString("zone")),
                        rs.getObject("day", LocalDate.class),
                        WarningSeverity.valueOf(rs.getString("severity")),
                        WarningCause.valueOf(rs.getString("cause")),
                        rs.getString("text_es"),
                        rs.getString("text_eu"),
                        rs.getObject("issued_at", OffsetDateTime.class).toInstant()))
                .list()
                .stream()
                .sorted(BY_SEVERITY)
                .toList();
    }
}
