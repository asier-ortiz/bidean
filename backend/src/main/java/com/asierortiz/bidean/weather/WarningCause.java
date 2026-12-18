package com.asierortiz.bidean.weather;

import java.util.Optional;

/** What a warning is about, of what matters to someone on a road. */
enum WarningCause {
    SNOW,
    FROST,
    HEAVY_RAIN,
    PERSISTENT_RAIN,
    WIND,
    /** A cause the service files under "others": its own words say which. */
    OTHER;

    /**
     * Reads Euskalmet's cause. Empty for those that are not the road's: the state of the sea and the
     * coast, heat and the risk of forest fires.
     */
    static Optional<WarningCause> of(String euskalmet) {
        return Optional.ofNullable(
                switch (euskalmet) {
                    case "SNOW" -> SNOW;
                    case "LOW_TEMPERATURES_FROST" -> FROST;
                    case "INTENSE_PRECIPITATIONS" -> HEAVY_RAIN;
                    case "PERSISTENT_PRECIPITATIONS" -> PERSISTENT_RAIN;
                    case "WIND_ON_EXPOSED_ZONES", "WIND_ON_NOT_EXPOSED_ZONES" -> WIND;
                    case "OTHER_CAUSES" -> OTHER;
                    default -> null;
                });
    }
}
