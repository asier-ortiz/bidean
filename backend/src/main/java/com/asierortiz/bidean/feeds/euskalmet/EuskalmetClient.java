package com.asierortiz.bidean.feeds.euskalmet;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;
import org.jspecify.annotations.Nullable;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.service.annotation.GetExchange;
import org.springframework.web.service.annotation.HttpExchange;

/**
 * Declarative HTTP client for Euskalmet's API; configured through
 * {@code spring.http.serviceclient.euskalmet.*}. The warnings of a zone are asked for in two steps:
 * what was issued on a day, which answers with the address of each day it was issued for, and then
 * each of those.
 */
@HttpExchange(accept = "application/json")
interface EuskalmetClient {

    /** The days a zone's warnings were issued for on a day: that day and the two after; empty before the day's issue. */
    @GetExchange("/euskalmet/alerts/zones/{zone}/forecast/at/{year}/{month}/{day}")
    List<Issued> issued(
            @RequestHeader("Authorization") String bearer,
            @PathVariable String zone,
            @PathVariable String year,
            @PathVariable String month,
            @PathVariable String day);

    /** What was issued on a day for one day: {@code date} is that day's digits, as in {@code 20221019}. */
    @GetExchange("/euskalmet/alerts/zones/{zone}/forecast/at/{year}/{month}/{day}/for/{date}")
    Forecast forecast(
            @RequestHeader("Authorization") String bearer,
            @PathVariable String zone,
            @PathVariable String year,
            @PathVariable String month,
            @PathVariable String day,
            @PathVariable String date);

    /** @param key the address of one day's warnings, which ends in that day's digits */
    record Issued(String key) {}

    /**
     * @param at when it was issued
     * @param forDay the start of the day it is about, in UTC: {@code 2022-10-18T22:00:00Z} is 19
     *     October in the Basque Country
     * @param severity GREEN, YELLOW, ORANGE or RED
     * @param items none on a green day
     */
    record Forecast(
            @Nullable String at,
            @JsonProperty("for") @Nullable String forDay,
            @Nullable String zoneId,
            @Nullable String severity,
            @Nullable List<Item> items) {}

    record Item(@Nullable String cause, @Nullable Description descriptionByLang) {}

    record Description(
            @JsonProperty("SPANISH") @Nullable String spanish,
            @JsonProperty("BASQUE") @Nullable String basque) {}
}
