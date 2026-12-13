package com.asierortiz.bidean.feeds.euskadi;

import com.asierortiz.bidean.feeds.euskadi.EuskadiTrafficClient.CameraPage;
import com.asierortiz.bidean.feeds.euskadi.EuskadiTrafficClient.IncidencePage;
import java.time.LocalDate;
import org.springframework.resilience.annotation.ConcurrencyLimit;
import org.springframework.resilience.annotation.Retryable;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClientException;

/**
 * Fetches pages from Open Data Euskadi, retrying transient failures. One request at a time: the
 * history backfill will read thousands of pages, and a public API deserves a polite client.
 */
@Component
class EuskadiDownloader {

    private final EuskadiTrafficClient client;

    EuskadiDownloader(EuskadiTrafficClient client) {
        this.client = client;
    }

    @ConcurrencyLimit(1)
    @Retryable(
            includes = RestClientException.class,
            maxRetriesString = "${bidean.feeds.retry.max-retries:3}",
            delayString = "${bidean.feeds.retry.delay:2s}",
            multiplier = 2)
    public CameraPage cameras(int page) {
        return client.cameras(page);
    }

    @ConcurrencyLimit(1)
    @Retryable(
            includes = RestClientException.class,
            maxRetriesString = "${bidean.feeds.retry.max-retries:3}",
            delayString = "${bidean.feeds.retry.delay:2s}",
            multiplier = 2)
    public IncidencePage incidences(LocalDate day, int page) {
        return client.incidences(day.getYear(), day.getMonthValue(), day.getDayOfMonth(), page);
    }
}
