package com.asierortiz.bidean.weather;

import com.asierortiz.bidean.feeds.FeedUnavailableException;
import com.asierortiz.bidean.feeds.FeedWarningForecast;
import com.asierortiz.bidean.feeds.WeatherWarningFeed;
import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Reads Euskalmet's warnings every half hour, once a key to its API has been given. Each day it issues,
 * zone by zone, what it warns of for that day and the two after; before a zone's first issue of the
 * day, what it issued the day before for today and after still stands.
 */
@Component
class WeatherWarningImport {

    private static final Logger log = LoggerFactory.getLogger(WeatherWarningImport.class);

    static final ZoneId BASQUE_TIME = ZoneId.of("Europe/Madrid");

    private final WeatherWarningFeed feed;
    private final JdbcWeatherWarnings warnings;
    private final Clock clock;

    WeatherWarningImport(WeatherWarningFeed feed, JdbcWeatherWarnings warnings, Clock clock) {
        this.feed = feed;
        this.warnings = warnings;
        this.clock = clock;
    }

    @Scheduled(
            fixedDelayString = "${bidean.weather.poll-interval}",
            initialDelayString = "${bidean.weather.initial-delay:1m}")
    void refresh() {
        if (!feed.configured()) {
            return;
        }
        try {
            importLatest();
        } catch (FeedUnavailableException e) {
            log.warn("Weather warnings not refreshed: {}", e.getMessage());
        }
    }

    /** @return how many warnings were stored: those that matter on the road, for today and after */
    int importLatest() {
        LocalDate today = LocalDate.now(clock.withZone(BASQUE_TIME));
        List<FeedWarningForecast> issued = new ArrayList<>(feed.issuedOn(today));
        Set<String> heardToday = issued.stream().map(FeedWarningForecast::zone).collect(Collectors.toSet());
        boolean everyZone =
                java.util.Arrays.stream(WarningZone.values()).allMatch(zone -> heardToday.contains(zone.name()));
        if (!everyZone) {
            feed.issuedOn(today.minusDays(1)).stream()
                    .filter(forecast -> !heardToday.contains(forecast.zone()))
                    .forEach(issued::add);
        }
        // One warning for each zone, day and cause: the two kinds of wind the service tells apart are one.
        Map<String, WeatherWarning> kept = new LinkedHashMap<>();
        for (FeedWarningForecast forecast : issued) {
            Optional<WarningZone> zone = WarningZone.of(forecast.zone());
            if (zone.isEmpty() || forecast.day().isBefore(today)) {
                continue;
            }
            for (FeedWarningForecast.Item item : forecast.items()) {
                Optional<WarningCause> cause = WarningCause.of(item.cause());
                Optional<WarningSeverity> severity =
                        WarningSeverity.inWords(item.spanish()).or(() -> WarningSeverity.of(forecast.severity()));
                if (cause.isEmpty() || severity.isEmpty()) {
                    continue;
                }
                WeatherWarning warning = WeatherWarning.of(
                        zone.get(),
                        forecast.day(),
                        severity.get(),
                        cause.get(),
                        item.spanish(),
                        item.basque(),
                        forecast.issuedAt());
                kept.merge(warning.id(), warning, WeatherWarningImport::moreSerious);
            }
        }
        warnings.replace(List.copyOf(kept.values()), clock.instant());
        log.info("Weather warnings: {} that matter on the road, from {} answers", kept.size(), issued.size());
        return kept.size();
    }

    private static WeatherWarning moreSerious(WeatherWarning one, WeatherWarning other) {
        return other.severity().compareTo(one.severity()) > 0 ? other : one;
    }
}
