package com.asierortiz.bidean.feeds;

import java.time.Instant;
import java.util.List;
import org.jspecify.annotations.Nullable;

/** How each external feed is doing, for the admin area. */
public interface FeedHealth {

    List<State> all();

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
