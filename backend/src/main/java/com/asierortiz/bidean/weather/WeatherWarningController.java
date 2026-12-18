package com.asierortiz.bidean.weather;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.jspecify.annotations.Nullable;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/{version}/weather")
@Tag(name = "Weather", description = "Euskalmet's weather warnings that matter on the road")
class WeatherWarningController {

    /**
     * Warnings read longer ago than this are not served: they are read every half hour, and one that
     * has been lifted since is worse than none.
     */
    static final Duration FRESH_FOR = Duration.ofHours(3);

    private final JdbcWeatherWarnings warnings;
    private final Clock clock;

    WeatherWarningController(JdbcWeatherWarnings warnings, Clock clock) {
        this.warnings = warnings;
        this.clock = clock;
    }

    @GetMapping(path = "/warnings", version = "v1")
    @Operation(
            summary = "The weather warnings in force and to come",
            description = "Euskalmet's warnings for snow, frost, rain and wind, by the zones it warns by, for today "
                    + "and the two days after, the most serious first. They are read every half hour; while they "
                    + "have not been read for three hours, or ever, readAt is null and no warning is given: that "
                    + "is not the same as there being none.")
    WarningReport warnings() {
        Instant now = clock.instant();
        Instant readAt = warnings.readAt()
                .filter(at -> !at.isBefore(now.minus(FRESH_FOR)))
                .orElse(null);
        if (readAt == null) {
            return new WarningReport(null, List.of());
        }
        LocalDate today = LocalDate.now(clock.withZone(WeatherWarningImport.BASQUE_TIME));
        return new WarningReport(readAt, warnings.from(today));
    }

    /**
     * @param readAt when the warnings were last read; null when they have not been read lately, and
     *     then nothing is known of them
     * @param warnings for today and after; empty when Euskalmet warns of nothing that matters on the
     *     road, and when nothing is known
     */
    record WarningReport(@Nullable Instant readAt, List<WeatherWarning> warnings) {}
}
