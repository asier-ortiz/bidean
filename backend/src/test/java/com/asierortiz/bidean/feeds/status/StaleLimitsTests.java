package com.asierortiz.bidean.feeds.status;

import static org.assertj.core.api.Assertions.assertThat;

import com.asierortiz.bidean.feeds.status.FreshnessController.FeedFreshness;
import java.time.Duration;
import java.time.Instant;
import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.Test;

class StaleLimitsTests {

    static final Instant NOW = Instant.parse("2026-12-18T10:00:00Z");

    /**
     * The intervals of application.yaml: DATEX every five minutes, cameras daily, history half-hourly,
     * OpenStreetMap monthly.
     */
    final StaleLimits limits = new StaleLimits(
            Duration.ofMinutes(5),
            Duration.ofHours(24),
            Duration.ofMinutes(30),
            Duration.ofMinutes(30),
            Duration.ofDays(30),
            Duration.ofDays(30));

    @Test
    void allowsEachFeedTwoOfItsOwnReads() {
        assertThat(limits.of(FeedName.EUSKADI_CAMERAS)).isEqualTo(Duration.ofHours(48));
        assertThat(limits.of(FeedName.EUSKADI_INCIDENCES)).isEqualTo(Duration.ofHours(1));
    }

    @Test
    void allowsHalfAnHourToAFeedReadMoreOftenThanThat() {
        assertThat(limits.of(FeedName.DATEX_SITUATIONS)).isEqualTo(Duration.ofMinutes(30));
    }

    @Test
    void followsAChangedSchedule() {
        StaleLimits weekly = new StaleLimits(
                Duration.ofMinutes(5),
                Duration.ofDays(7),
                Duration.ofMinutes(30),
                Duration.ofMinutes(30),
                Duration.ofDays(30),
                Duration.ofDays(30));

        assertThat(weekly.of(FeedName.EUSKADI_CAMERAS)).isEqualTo(Duration.ofDays(14));
    }

    @Test
    void camerasReadThisMorningAreNotStale() {
        assertThat(readAgo(FeedName.EUSKADI_CAMERAS, Duration.ofHours(12)).stale())
                .isFalse();
    }

    @Test
    void camerasAreStaleOnceTwoDailyReadsHaveBeenMissed() {
        assertThat(readAgo(FeedName.EUSKADI_CAMERAS, Duration.ofHours(47)).stale())
                .isFalse();
        assertThat(readAgo(FeedName.EUSKADI_CAMERAS, Duration.ofHours(49)).stale())
                .isTrue();
    }

    @Test
    void theHistoryIsNotStaleWhileItsNextReadIsUnderWay() {
        // Read every half hour, its last success is a little over half an hour old as each read starts.
        assertThat(readAgo(FeedName.EUSKADI_INCIDENCES, Duration.ofMinutes(31)).stale())
                .isFalse();
        assertThat(readAgo(FeedName.EUSKADI_INCIDENCES, Duration.ofMinutes(61)).stale())
                .isTrue();
    }

    @Test
    void liveTrafficIsStaleAfterHalfAnHourAsBefore() {
        assertThat(readAgo(FeedName.DATEX_SITUATIONS, Duration.ofMinutes(29)).stale())
                .isFalse();
        assertThat(readAgo(FeedName.DATEX_SITUATIONS, Duration.ofMinutes(31)).stale())
                .isTrue();
    }

    @Test
    void anImportFromOpenStreetMapIsStaleAfterAWeekOfFailedNightsOnceItIsDue() {
        // Imported a month ago: due tonight, and not stale for being so.
        assertThat(readAgo(FeedName.OSM_ROADS, Duration.ofDays(31)).stale()).isFalse();
        assertThat(readAgo(FeedName.OSM_ROADS, Duration.ofDays(36)).stale()).isFalse();
        assertThat(readAgo(FeedName.OSM_ROADS, Duration.ofDays(38)).stale()).isTrue();
        assertThat(readAgo(FeedName.OSM_TOWNS, Duration.ofDays(38)).stale()).isTrue();
    }

    @Test
    void aFeedNeverReadIsStale() {
        assertThat(freshness(FeedName.EUSKADI_CAMERAS, null).stale()).isTrue();

        FeedStatus onlyFailed = new FeedStatus(FeedName.EUSKADI_CAMERAS);
        onlyFailed.failed(NOW.minusSeconds(60), "503");
        assertThat(freshness(FeedName.EUSKADI_CAMERAS, onlyFailed).stale()).isTrue();
    }

    @Test
    void liveTrafficReadFineIsStaleOnceItsPublisherHasPublishedNothingForAnHour() {
        // It publishes every ten minutes: one of fifty minutes ago is a few late, as happens.
        assertThat(publishedAgo(FeedName.DATEX_SITUATIONS, Duration.ofMinutes(50)))
                .extracting(FeedFreshness::stale, FeedFreshness::silent)
                .containsExactly(false, false);
        // On 21 Dec 2026 it answered for hours with the publication of 13:48.
        assertThat(publishedAgo(FeedName.DATEX_SITUATIONS, Duration.ofHours(7)))
                .extracting(FeedFreshness::stale, FeedFreshness::silent)
                .containsExactly(true, true);
    }

    @Test
    void weatherWarningsThatHaveNotChangedForDaysAreNotSilent() {
        // Euskalmet publishes when its warnings change: three days of the same ones are news of nothing.
        assertThat(publishedAgo(FeedName.EUSKALMET_WARNINGS, Duration.ofDays(3)))
                .extracting(FeedFreshness::stale, FeedFreshness::silent)
                .containsExactly(false, false);
    }

    @Test
    void aFeedThatCannotBeReadIsStaleButNotSilent() {
        // Its last publication is old because the reading fails, which says nothing of the publisher.
        FeedStatus status = new FeedStatus(FeedName.DATEX_SITUATIONS);
        status.succeeded(NOW.minus(Duration.ofHours(2)), NOW.minus(Duration.ofHours(2)));
        status.failed(NOW.minusSeconds(60), "503");

        assertThat(freshness(FeedName.DATEX_SITUATIONS, status))
                .extracting(FeedFreshness::stale, FeedFreshness::silent)
                .containsExactly(true, false);
    }

    private FeedFreshness readAgo(FeedName feed, Duration ago) {
        FeedStatus status = new FeedStatus(feed);
        status.succeeded(NOW.minus(ago), null);
        return freshness(feed, status);
    }

    /** Read two minutes ago, which found the publisher's last publication this old. */
    private FeedFreshness publishedAgo(FeedName feed, Duration ago) {
        FeedStatus status = new FeedStatus(feed);
        status.succeeded(NOW.minus(Duration.ofMinutes(2)), NOW.minus(ago));
        return freshness(feed, status);
    }

    private FeedFreshness freshness(FeedName feed, @Nullable FeedStatus status) {
        return FeedFreshness.of(feed, status, NOW, limits.of(feed), limits.silentAfter(feed));
    }
}
