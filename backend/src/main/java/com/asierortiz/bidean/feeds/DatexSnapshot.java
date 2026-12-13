package com.asierortiz.bidean.feeds;

import java.time.Instant;
import java.util.List;

/**
 * One publication of the DATEX II feed.
 *
 * @param publishedAt when the publisher generated it; it only advances every ten minutes or so
 * @param situations every situation active at that moment, one entry per situation
 */
public record DatexSnapshot(Instant publishedAt, List<DatexSituation> situations) {

    public DatexSnapshot {
        situations = List.copyOf(situations);
    }
}
