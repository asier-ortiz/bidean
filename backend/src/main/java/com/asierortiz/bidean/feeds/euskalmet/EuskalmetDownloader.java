package com.asierortiz.bidean.feeds.euskalmet;

import com.asierortiz.bidean.feeds.euskalmet.EuskalmetClient.Forecast;
import com.asierortiz.bidean.feeds.euskalmet.EuskalmetClient.Issued;
import java.time.LocalDate;
import java.util.List;
import org.springframework.resilience.annotation.ConcurrencyLimit;
import org.springframework.resilience.annotation.Retryable;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClientException;

/** Asks Euskalmet with a token that is still good, one request at a time, retrying transient failures. */
@Component
class EuskalmetDownloader {

    private final EuskalmetClient client;
    private final EuskalmetToken token;

    EuskalmetDownloader(EuskalmetClient client, EuskalmetToken token) {
        this.client = client;
        this.token = token;
    }

    @ConcurrencyLimit(1)
    @Retryable(
            includes = RestClientException.class,
            maxRetriesString = "${bidean.feeds.retry.max-retries:3}",
            delayString = "${bidean.feeds.retry.delay:2s}",
            multiplier = 2)
    public List<Issued> issued(String zone, LocalDate day) {
        List<Issued> issued = client.issued(
                token.bearer(), zone, year(day), twoDigits(day.getMonthValue()), twoDigits(day.getDayOfMonth()));
        return issued == null ? List.of() : issued;
    }

    @ConcurrencyLimit(1)
    @Retryable(
            includes = RestClientException.class,
            maxRetriesString = "${bidean.feeds.retry.max-retries:3}",
            delayString = "${bidean.feeds.retry.delay:2s}",
            multiplier = 2)
    public Forecast forecast(String zone, LocalDate day, String date) {
        return client.forecast(
                token.bearer(), zone, year(day), twoDigits(day.getMonthValue()), twoDigits(day.getDayOfMonth()), date);
    }

    private static String year(LocalDate day) {
        return String.valueOf(day.getYear());
    }

    private static String twoDigits(int value) {
        return value < 10 ? "0" + value : String.valueOf(value);
    }
}
