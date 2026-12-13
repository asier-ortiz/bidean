package com.asierortiz.bidean.feeds.status;

import com.asierortiz.bidean.feeds.FeedHealth;
import com.asierortiz.bidean.feeds.status.FreshnessController.FeedFreshness;
import java.util.List;
import org.springframework.stereotype.Component;

@Component
class FeedHealthReport implements FeedHealth {

    private final FreshnessController freshness;

    FeedHealthReport(FreshnessController freshness) {
        this.freshness = freshness;
    }

    @Override
    public List<State> all() {
        return freshness.freshness().stream().map(FeedHealthReport::state).toList();
    }

    private static State state(FeedFreshness feed) {
        return new State(
                feed.feed().name(),
                feed.lastSuccessAt(),
                feed.publishedAt(),
                feed.lastFailureAt(),
                feed.consecutiveFailures(),
                feed.stale());
    }
}
