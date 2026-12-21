package com.asierortiz.bidean.feeds.status;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;

import com.asierortiz.bidean.feeds.FeedHealth;
import com.asierortiz.bidean.feeds.WeatherWarningFeed;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import org.junit.jupiter.api.Test;

class FeedHealthReportTests {

    static final Instant NOW = Instant.parse("2026-12-19T10:00:00Z");

    private final FeedStatusRepository statuses = mock(FeedStatusRepository.class);
    private final WeatherWarningFeed warnings = mock(WeatherWarningFeed.class);
    private final FeedHealthReport report = new FeedHealthReport(
            new FreshnessController(
                    statuses,
                    new StaleLimits(
                            Duration.ofMinutes(5),
                            Duration.ofHours(24),
                            Duration.ofMinutes(30),
                            Duration.ofMinutes(30),
                            Duration.ofDays(30),
                            Duration.ofDays(30)),
                    Clock.fixed(NOW, ZoneOffset.UTC)),
            warnings);

    @Test
    void countsAsOverdueTheFeedsThatAreStale() {
        given(warnings.configured()).willReturn(true);
        given(statuses.findAll())
                .willReturn(List.of(
                        read(FeedName.DATEX_SITUATIONS, Duration.ofMinutes(2)),
                        read(FeedName.EUSKADI_CAMERAS, Duration.ofHours(49)),
                        read(FeedName.EUSKADI_INCIDENCES, Duration.ofMinutes(10)),
                        read(FeedName.EUSKALMET_WARNINGS, Duration.ofMinutes(10)),
                        read(FeedName.OSM_ROADS, Duration.ofDays(40))));

        // The towns have never been imported, which is as stale as can be.
        assertThat(report.overdue())
                .extracting(FeedHealth.State::feed)
                .containsExactly("EUSKADI_CAMERAS", "OSM_ROADS", "OSM_TOWNS");
    }

    @Test
    void leavesOutTheWeatherWarningsWhileNoKeyToThemHasBeenGiven() {
        given(statuses.findAll()).willReturn(List.of(read(FeedName.DATEX_SITUATIONS, Duration.ofMinutes(2))));

        given(warnings.configured()).willReturn(false);
        assertThat(report.overdue()).extracting(FeedHealth.State::feed).doesNotContain("EUSKALMET_WARNINGS");
        // Still shown as it is where every feed is listed.
        assertThat(report.all())
                .filteredOn(FeedHealth.State::stale)
                .extracting(FeedHealth.State::feed)
                .contains("EUSKALMET_WARNINGS");

        given(warnings.configured()).willReturn(true);
        assertThat(report.overdue()).extracting(FeedHealth.State::feed).contains("EUSKALMET_WARNINGS");
    }

    @Test
    void countsAsOverdueTheLiveFeedWhosePublisherHasFallenSilent() {
        given(warnings.configured()).willReturn(true);
        FeedStatus situations = new FeedStatus(FeedName.DATEX_SITUATIONS);
        situations.succeeded(NOW.minus(Duration.ofMinutes(2)), NOW.minus(Duration.ofHours(7)));
        given(statuses.findAll()).willReturn(List.of(situations));

        assertThat(report.overdue())
                .filteredOn(state -> state.feed().equals("DATEX_SITUATIONS"))
                .extracting(FeedHealth.State::stale, FeedHealth.State::silent)
                .containsExactly(tuple(true, true));
    }

    private static FeedStatus read(FeedName feed, Duration ago) {
        FeedStatus status = new FeedStatus(feed);
        status.succeeded(NOW.minus(ago), null);
        return status;
    }
}
