package com.asierortiz.bidean.feeds.osm;

import com.asierortiz.bidean.feeds.osm.OverpassClient.OverpassResult;
import org.springframework.resilience.annotation.Retryable;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClientException;

/**
 * Runs a query, retrying with a long exponential back-off: the public Overpass instances turn queries
 * away when they are busy ("at capacity"), and ask clients to wait and retry.
 */
@Component
class OverpassDownloader {

    private final OverpassClient client;

    OverpassDownloader(OverpassClient client) {
        this.client = client;
    }

    @Retryable(
            includes = RestClientException.class,
            maxRetriesString = "${bidean.feeds.overpass.max-retries:4}",
            delayString = "${bidean.feeds.overpass.retry-delay:30s}",
            multiplier = 2)
    public OverpassResult query(String query) {
        return client.interpreter(query);
    }
}
