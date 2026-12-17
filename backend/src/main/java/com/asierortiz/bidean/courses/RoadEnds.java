package com.asierortiz.bidean.courses;

import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Point;

/**
 * The two ends of a road's course, each named after the town or village nearest to it. Which end comes
 * first, the course does not say: {@link #from(Point)} puts first the one nearer a given point, the
 * road's first kilometre say.
 */
public record RoadEnds(End one, End other) {

    /** One end, and the place it is named after; none when no place lies near enough. */
    public record End(Point at, @Nullable String place) {}

    /** The ends, the one nearer a point first. */
    public RoadEnds from(Point start) {
        return one.at().distance(start) <= other.at().distance(start) ? this : new RoadEnds(other, one);
    }
}
