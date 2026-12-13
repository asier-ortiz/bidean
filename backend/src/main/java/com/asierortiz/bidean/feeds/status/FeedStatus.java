package com.asierortiz.bidean.feeds.status;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Instant;
import org.jspecify.annotations.Nullable;

/** The last outcome of reading one feed. */
@Entity
@Table(name = "feed_status")
class FeedStatus {

    @Id
    @Enumerated(EnumType.STRING)
    private FeedName feed;

    private @Nullable Instant lastSuccessAt;

    /** The publisher's own timestamp of the last content read, when the feed has one. */
    private @Nullable Instant publishedAt;

    private @Nullable Instant lastFailureAt;

    @Column(length = 500)
    private @Nullable String lastError;

    private int consecutiveFailures;

    protected FeedStatus() {
        this.feed = FeedName.DATEX_SITUATIONS;
    }

    FeedStatus(FeedName feed) {
        this.feed = feed;
    }

    void succeeded(Instant at, @Nullable Instant publishedAt) {
        this.lastSuccessAt = at;
        this.publishedAt = publishedAt;
        this.consecutiveFailures = 0;
    }

    void failed(Instant at, String error) {
        this.lastFailureAt = at;
        this.lastError = error.length() > 500 ? error.substring(0, 500) : error;
        this.consecutiveFailures++;
    }

    FeedName feed() {
        return feed;
    }

    @Nullable Instant lastSuccessAt() {
        return lastSuccessAt;
    }

    @Nullable Instant publishedAt() {
        return publishedAt;
    }

    @Nullable Instant lastFailureAt() {
        return lastFailureAt;
    }

    int consecutiveFailures() {
        return consecutiveFailures;
    }
}
