package com.asierortiz.bidean.feeds;

import java.time.Instant;
import java.util.List;
import org.jspecify.annotations.Nullable;

/** How each external feed is doing, for the admin area. */
public interface FeedHealth {

    List<State> all();

    /**
     * @param feed the feed's name, e.g. DATEX_SITUATIONS
     * @param stale no successful read for two of the feed's own intervals (half an hour at least), or
     *     ever
     */
    record State(
            String feed,
            @Nullable Instant lastSuccessAt,
            @Nullable Instant publishedAt,
            @Nullable Instant lastFailureAt,
            int consecutiveFailures,
            boolean stale) {}
}
