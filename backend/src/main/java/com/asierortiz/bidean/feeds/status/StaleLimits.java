package com.asierortiz.bidean.feeds.status;

import java.time.Duration;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * How long each feed may go without a successful read before it counts as stale: two of its own reads
 * missed, and never under half an hour. The camera list is read once a day and the DATEX publication
 * every five minutes, so one limit for all of them called the cameras stale from half an hour after
 * each read until the next day's.
 *
 * <p>The intervals are the settings that schedule the reads, so a changed schedule moves its limit.
 */
@Component
class StaleLimits {

    /** What a feed gave under half an hour ago needs no warning, however often the feed is read. */
    static final Duration AT_LEAST = Duration.ofMinutes(30);

    private final Duration situations;
    private final Duration cameras;
    private final Duration incidences;
    private final Duration warnings;

    StaleLimits(
            @Value("${bidean.incidents.poll-interval}") Duration situations,
            @Value("${bidean.cameras.refresh-interval}") Duration cameras,
            @Value("${bidean.history.poll-interval}") Duration incidences,
            @Value("${bidean.weather.poll-interval}") Duration warnings) {
        this.situations = situations;
        this.cameras = cameras;
        this.incidences = incidences;
        this.warnings = warnings;
    }

    Duration of(FeedName feed) {
        Duration twoReads = readEvery(feed).multipliedBy(2);
        return twoReads.compareTo(AT_LEAST) > 0 ? twoReads : AT_LEAST;
    }

    private Duration readEvery(FeedName feed) {
        return switch (feed) {
            case DATEX_SITUATIONS -> situations;
            case EUSKADI_CAMERAS -> cameras;
            case EUSKADI_INCIDENCES -> incidences;
            case EUSKALMET_WARNINGS -> warnings;
        };
    }
}
