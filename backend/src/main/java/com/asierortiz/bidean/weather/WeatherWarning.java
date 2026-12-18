package com.asierortiz.bidean.weather;

import com.asierortiz.bidean.towns.Province;
import java.time.Instant;
import java.time.LocalDate;
import org.jspecify.annotations.Nullable;

/**
 * A warning of Euskalmet for a zone and a day.
 *
 * @param id the zone, the day and the cause
 * @param province the province the zone is part of
 * @param day the day it is for, in the Basque Country's time
 * @param spanish the warning in Euskalmet's own words, which say its hours and where within the zone
 * @param basque the same in Basque
 * @param issuedAt when Euskalmet issued it
 */
record WeatherWarning(
        String id,
        WarningZone zone,
        Province province,
        LocalDate day,
        WarningSeverity severity,
        WarningCause cause,
        @Nullable String spanish,
        @Nullable String basque,
        Instant issuedAt) {

    static WeatherWarning of(
            WarningZone zone,
            LocalDate day,
            WarningSeverity severity,
            WarningCause cause,
            @Nullable String spanish,
            @Nullable String basque,
            Instant issuedAt) {
        return new WeatherWarning(
                zone.name() + "/" + day + "/" + cause.name(),
                zone,
                zone.province(),
                day,
                severity,
                cause,
                spanish,
                basque,
                issuedAt);
    }
}
