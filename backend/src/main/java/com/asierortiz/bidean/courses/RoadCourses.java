package com.asierortiz.bidean.courses;

import com.asierortiz.bidean.feeds.FeedPlace;
import com.asierortiz.bidean.shared.RoadCode;
import java.util.List;
import java.util.Optional;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.MultiLineString;
import org.locationtech.jts.geom.Point;

/** The course of each road, from OpenStreetMap (© OpenStreetMap contributors, ODbL). */
public interface RoadCourses {

    /** The road's whole course: its carriageways, merged where nothing else meets them; empty when unknown. */
    Optional<MultiLineString> course(RoadCode road);

    /**
     * The road from one point near it to another, along its course; empty when the road's course is
     * unknown, either point is not near it, or no plausible way along the road joins them.
     */
    Optional<LineString> between(RoadCode road, Point from, Point to);

    /** The point of the road's course nearest to one near it; empty when unknown or not near. */
    Optional<Point> onto(RoadCode road, Point point);

    /** The ends of the road's course, each named after the town or village nearest to it; empty when unknown. */
    Optional<RoadEnds> ends(RoadCode road);

    /** The town or village a point is named after, as the ends of a course are; empty when none lies near. */
    Optional<String> placeAt(Point point);

    /**
     * Every city, town, village and hamlet the last import brought, and every district of one, in no
     * order; empty before the first.
     */
    List<FeedPlace> places();
}
