package com.asierortiz.bidean.feeds.euskadi;

import com.asierortiz.bidean.feeds.FeedPosition;
import org.jspecify.annotations.Nullable;

/** Positions as Open Data Euskadi publishes them: two strings, in one of two coordinate systems. */
final class EuskadiPositions {

    private EuskadiPositions() {}

    /**
     * Most publishers give WGS 84 degrees; Bizkaia puts UTM 30N metres in the same fields, northing
     * in "latitude". Anything that is not a valid latitude is therefore a projected position. Zero in
     * both means unknown.
     */
    static @Nullable FeedPosition parse(@Nullable String latitude, @Nullable String longitude) {
        try {
            double y = Double.parseDouble(String.valueOf(latitude));
            double x = Double.parseDouble(String.valueOf(longitude));
            if (x == 0 && y == 0) {
                return null;
            }
            return Math.abs(y) <= 90 && Math.abs(x) <= 180
                    ? new FeedPosition(x, y, FeedPosition.WGS84)
                    : new FeedPosition(x, y, FeedPosition.ETRS89_UTM_30N);
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
