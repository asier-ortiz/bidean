package com.asierortiz.bidean.feeds.status;

import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.binder.MeterBinder;
import java.time.Clock;
import java.time.Duration;
import org.springframework.stereotype.Component;

/**
 * {@code bidean.feed.age}: seconds since each feed was last read successfully, the one number that
 * says whether the pages are telling the truth. {@code bidean.feed.failures}: failures in a row.
 */
@Component
class FeedMetrics implements MeterBinder {

    private final FeedStatusRepository statuses;
    private final Clock clock;

    FeedMetrics(FeedStatusRepository statuses, Clock clock) {
        this.statuses = statuses;
        this.clock = clock;
    }

    @Override
    public void bindTo(MeterRegistry registry) {
        for (FeedName feed : FeedName.values()) {
            Gauge.builder("bidean.feed.age", () -> age(feed))
                    .description("Seconds since the feed was last read successfully")
                    .baseUnit("seconds")
                    .tag("feed", feed.name())
                    .register(registry);
            Gauge.builder(
                            "bidean.feed.failures",
                            () -> statuses.findById(feed)
                                    .map(FeedStatus::consecutiveFailures)
                                    .orElse(0))
                    .description("Failed reads in a row")
                    .tag("feed", feed.name())
                    .register(registry);
        }
    }

    private double age(FeedName feed) {
        return statuses.findById(feed)
                .map(FeedStatus::lastSuccessAt)
                .map(last -> (double) Duration.between(last, clock.instant()).toSeconds())
                .orElse(Double.NaN);
    }
}
