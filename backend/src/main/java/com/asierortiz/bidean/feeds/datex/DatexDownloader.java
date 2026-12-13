package com.asierortiz.bidean.feeds.datex;

import org.springframework.resilience.annotation.Retryable;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClientException;

/**
 * Downloads the publication, retrying with exponential back-off: the NAP's CDN answers an
 * occasional 5xx or times out, and one failed poll should not leave the live map stale.
 */
@Component
class DatexDownloader {

    private final DatexClient client;

    DatexDownloader(DatexClient client) {
        this.client = client;
    }

    @Retryable(
            includes = RestClientException.class,
            maxRetriesString = "${bidean.feeds.retry.max-retries:3}",
            delayString = "${bidean.feeds.retry.delay:2s}",
            multiplier = 2)
    public byte[] download() {
        return client.situationPublication();
    }
}
