package com.asierortiz.bidean.feeds.status;

import com.asierortiz.bidean.feeds.FeedHealth;
import com.asierortiz.bidean.feeds.WeatherWarningFeed;
import com.asierortiz.bidean.feeds.status.FreshnessController.FeedFreshness;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
class FeedHealthReport implements FeedHealth {

    private final FreshnessController freshness;
    private final WeatherWarningFeed warnings;

    FeedHealthReport(FreshnessController freshness, WeatherWarningFeed warnings) {
        this.freshness = freshness;
        this.warnings = warnings;
    }

    @Override
    public List<State> all() {
        return freshness.freshness().stream().map(FeedHealthReport::state).toList();
    }

    @Override
    public boolean liveTrafficStale() {
        return freshness.freshness().stream()
                .filter(feed -> feed.feed() == FeedName.DATEX_SITUATIONS)
                .anyMatch(FeedFreshness::stale);
    }

    @Override
    public List<State> overdue() {
        return freshness.freshness().stream()
                .filter(FeedFreshness::stale)
                .filter(feed -> feed.feed() != FeedName.EUSKALMET_WARNINGS || warnings.configured())
                .map(FeedHealthReport::state)
                .toList();
    }

    private static State state(FeedFreshness feed) {
        return new State(
                feed.feed().name(),
                feed.lastSuccessAt(),
                feed.publishedAt(),
                feed.lastFailureAt(),
                feed.consecutiveFailures(),
                feed.stale(),
                feed.silent());
    }
}
