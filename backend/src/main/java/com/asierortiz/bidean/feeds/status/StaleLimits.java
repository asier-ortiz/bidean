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
 * <p>The imports from OpenStreetMap go otherwise: one a month, tried again every night once it is due.
 * Two of them missed would be two months; a week of failed nights after the month is news enough.
 *
 * <p>The intervals are the settings that schedule the reads, so a changed schedule moves its limit.
 */
@Component
class StaleLimits {

    /** What a feed gave under half an hour ago needs no warning, however often the feed is read. */
    static final Duration AT_LEAST = Duration.ofMinutes(30);

    /** The nights an import from OpenStreetMap may fail, once it is due, before it counts as stale. */
    static final Duration NIGHTS_TO_RETRY = Duration.ofDays(7);

    private final Duration situations;
    private final Duration cameras;
    private final Duration incidences;
    private final Duration warnings;
    private final Duration roads;
    private final Duration towns;

    StaleLimits(
            @Value("${bidean.incidents.poll-interval}") Duration situations,
            @Value("${bidean.cameras.refresh-interval}") Duration cameras,
            @Value("${bidean.history.poll-interval}") Duration incidences,
            @Value("${bidean.weather.poll-interval}") Duration warnings,
            @Value("${bidean.courses.refresh-after}") Duration roads,
            @Value("${bidean.towns.refresh-after}") Duration towns) {
        this.situations = situations;
        this.cameras = cameras;
        this.incidences = incidences;
        this.warnings = warnings;
        this.roads = roads;
        this.towns = towns;
    }

    Duration of(FeedName feed) {
        return switch (feed) {
            case DATEX_SITUATIONS -> twoReads(situations);
            case EUSKADI_CAMERAS -> twoReads(cameras);
            case EUSKADI_INCIDENCES -> twoReads(incidences);
            case EUSKALMET_WARNINGS -> twoReads(warnings);
            case OSM_ROADS -> roads.plus(NIGHTS_TO_RETRY);
            case OSM_TOWNS -> towns.plus(NIGHTS_TO_RETRY);
        };
    }

    private static Duration twoReads(Duration readEvery) {
        Duration twoReads = readEvery.multipliedBy(2);
        return twoReads.compareTo(AT_LEAST) > 0 ? twoReads : AT_LEAST;
    }
}
