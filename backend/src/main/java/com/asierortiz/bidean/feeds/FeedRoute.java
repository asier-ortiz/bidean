package com.asierortiz.bidean.feeds;

import com.asierortiz.bidean.shared.RoadCode;
import java.time.LocalDate;
import java.util.List;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.Point;

/**
 * One way of driving between two points.
 *
 * @param metres its length
 * @param seconds what it takes with no traffic, as the engine reckons it
 * @param steps what it is made of, in the order it is driven
 * @param mapDate the day the engine's map is of; null when it does not say
 */
public record FeedRoute(
        double metres,
        double seconds,
        List<Step> steps,
        @Nullable LocalDate mapDate) {

    /**
     * A stretch driven along one way of the map.
     *
     * @param roads the roads whose code it carries: none on a street or a slip road, two where two
     *     roads share a carriageway
     * @param metres its length
     * @param from where it starts, in WGS 84 (SRID 4326)
     * @param to where it ends
     * @param toll whether it is on a toll road
     * @param path the line it is driven along, from where it starts to where it ends
     */
    public record Step(List<RoadCode> roads, double metres, Point from, Point to, boolean toll, LineString path) {}
}
