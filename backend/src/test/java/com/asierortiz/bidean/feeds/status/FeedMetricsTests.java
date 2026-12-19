package com.asierortiz.bidean.feeds.status;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;

import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import org.junit.jupiter.api.Test;

class FeedMetricsTests {

    private static final Instant NOW = Instant.parse("2026-12-18T12:00:00Z");

    private final FeedStatusRepository statuses = mock(FeedStatusRepository.class);
    private final SimpleMeterRegistry registry = new SimpleMeterRegistry();

    @Test
    void givesEachFeedsAgeAndTheAgeAtWhichItCountsAsStale() {
        FeedStatus cameras = new FeedStatus(FeedName.EUSKADI_CAMERAS);
        cameras.succeeded(NOW.minus(Duration.ofHours(12)), null);
        given(statuses.findById(FeedName.EUSKADI_CAMERAS)).willReturn(Optional.of(cameras));
        given(statuses.findById(FeedName.DATEX_SITUATIONS)).willReturn(Optional.empty());
        new FeedMetrics(
                        statuses,
                        new StaleLimits(
                                Duration.ofMinutes(5),
                                Duration.ofHours(24),
                                Duration.ofMinutes(30),
                                Duration.ofMinutes(30),
                                Duration.ofDays(30),
                                Duration.ofDays(30)),
                        Clock.fixed(NOW, ZoneOffset.UTC))
                .bindTo(registry);

        // Read twelve hours ago, and stale only after two days: a dashboard has both to tell it is well.
        assertThat(gauge("bidean.feed.age", FeedName.EUSKADI_CAMERAS)).isEqualTo(12 * 3600.0);
        assertThat(gauge("bidean.feed.stale.after", FeedName.EUSKADI_CAMERAS)).isEqualTo(48 * 3600.0);
        assertThat(gauge("bidean.feed.stale.after", FeedName.DATEX_SITUATIONS)).isEqualTo(30 * 60.0);
        assertThat(gauge("bidean.feed.stale.after", FeedName.EUSKADI_INCIDENCES))
                .isEqualTo(3600.0);
        // Never read: no age to give.
        assertThat(gauge("bidean.feed.age", FeedName.DATEX_SITUATIONS)).isNaN();
    }

    private double gauge(String name, FeedName feed) {
        return registry.get(name).tag("feed", feed.name()).gauge().value();
    }
}
