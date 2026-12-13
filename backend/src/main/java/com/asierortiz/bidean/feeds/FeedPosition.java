package com.asierortiz.bidean.feeds;

/**
 * A position in the coordinate reference system the publisher used. Transforming it to WGS 84 is
 * left to PostGIS ({@code ST_Transform}), which knows every system by its EPSG code.
 *
 * @param x longitude or easting
 * @param y latitude or northing
 * @param srid EPSG code: {@link #WGS84} or {@link #ETRS89_UTM_30N}
 */
public record FeedPosition(double x, double y, int srid) {

    public static final int WGS84 = 4326;
    public static final int ETRS89_UTM_30N = 25830;
}
