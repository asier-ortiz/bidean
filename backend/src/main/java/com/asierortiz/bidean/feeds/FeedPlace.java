package com.asierortiz.bidean.feeds;

import org.locationtech.jts.geom.Point;

/**
 * A populated place as OpenStreetMap maps it: a city, town, village or hamlet, by its name.
 *
 * @param location in WGS 84 (SRID 4326)
 */
public record FeedPlace(String name, Kind kind, Point location) {

    /** From the largest to the smallest: OpenStreetMap's {@code place} values. */
    public enum Kind {
        CITY,
        TOWN,
        VILLAGE,
        HAMLET
    }
}
