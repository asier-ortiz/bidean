package com.asierortiz.bidean.feeds;

import java.time.Instant;
import java.util.List;
import org.jspecify.annotations.Nullable;

/**
 * How each external feed is doing: for the admin area, and for whoever must not pass on as news what a
 * feed that has stopped still says.
 */
public interface FeedHealth {

    List<State> all();

    /**
     * Whether the live traffic may be out of date: the DATEX feed has not been read for too long, or
     * ever, or it is read fine while its publisher publishes nothing new. What it lists may then have
     * changed on the roads since, as from 13:48 on 21 Dec 2026, when it stopped for days.
     */
    boolean liveTrafficStale();

    /**
     * The feeds that should have been read by now and have not: the stale ones, without a feed that was
     * never set up to be read (Euskalmet's warnings, while no key to its API has been given), which is
     * stale for good and wrong with nothing.
     */
    List<State> overdue();

    /**
     * @param feed the feed's name, e.g. DATEX_SITUATIONS
     * @param stale no successful read for two of the feed's own intervals (half an hour at least), or
     *     ever, or silent
     * @param silent read fine, but its publisher has published nothing new for longer than it ever goes
     *     quiet ({@link DatexFeed#SILENT_AFTER})
     */
    record State(
            String feed,
            @Nullable Instant lastSuccessAt,
            @Nullable Instant publishedAt,
            @Nullable Instant lastFailureAt,
            int consecutiveFailures,
            boolean stale,
            boolean silent) {}
}
