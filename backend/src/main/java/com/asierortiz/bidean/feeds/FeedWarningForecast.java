package com.asierortiz.bidean.feeds;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.jspecify.annotations.Nullable;

/**
 * What Euskalmet says of a zone for a day.
 *
 * @param zone the zone, as the service names it: {@code BIZKAIA_INTERIOR}, {@code TRANSITION}…
 * @param day the day it is about, in the Basque Country's time
 * @param issuedAt when it was issued
 * @param severity {@code GREEN} when it warns of nothing, else {@code YELLOW}, {@code ORANGE} or
 *     {@code RED}: the most severe of its warnings
 * @param items its warnings, one for each cause; none on a green day
 */
public record FeedWarningForecast(String zone, LocalDate day, Instant issuedAt, String severity, List<Item> items) {

    /**
     * @param cause as the service names it: {@code SNOW}, {@code LOW_TEMPERATURES_FROST},
     *     {@code FOREST_FIRE_RISK}…
     * @param spanish the warning in the service's own words, which carry its level, its hours and
     *     where within the zone
     * @param basque the same in Basque
     */
    public record Item(
            String cause,
            @Nullable String spanish,
            @Nullable String basque) {}
}
