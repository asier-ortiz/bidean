package com.asierortiz.bidean.shared;

import java.util.Arrays;

/**
 * A rectangle in WGS 84 degrees: a map viewport sent by the web client as
 * {@code minLon,minLat,maxLon,maxLat}, or the extent of a road.
 *
 * <p>{@link #valueOf(String)} lets Spring bind it straight from a request parameter; a malformed
 * value becomes a 400 Problem Details response.
 */
public record BoundingBox(double minLon, double minLat, double maxLon, double maxLat) {

    public BoundingBox {
        if (minLon < -180 || maxLon > 180 || minLat < -90 || maxLat > 90 || minLon >= maxLon || minLat >= maxLat) {
            throw new IllegalArgumentException("Not a valid bounding box");
        }
    }

    public static BoundingBox valueOf(String raw) {
        double[] values;
        try {
            values = Arrays.stream(raw.split(","))
                    .map(String::strip)
                    .mapToDouble(Double::parseDouble)
                    .toArray();
        } catch (NumberFormatException e) {
            throw new IllegalArgumentException("A bounding box is four numbers: minLon,minLat,maxLon,maxLat", e);
        }
        if (values.length != 4) {
            throw new IllegalArgumentException("A bounding box is four numbers: minLon,minLat,maxLon,maxLat");
        }
        return new BoundingBox(values[0], values[1], values[2], values[3]);
    }

    public org.locationtech.jts.geom.Envelope envelope() {
        return new org.locationtech.jts.geom.Envelope(minLon, maxLon, minLat, maxLat);
    }
}
