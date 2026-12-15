package com.asierortiz.bidean.history;

import com.asierortiz.bidean.shared.RoadCode;
import java.time.Instant;
import org.locationtech.jts.geom.Point;

/**
 * Kilometre points as the live feed publishes them. When the feed gives an incident's coordinates with
 * its kilometre, that is where the Traffic Directorate places that kilometre of the road: the kilometre
 * index prefers such a point to the history's median, and learns from them the roads and stretches the
 * history does not cover.
 */
public interface KilometreAnchors {

    /**
     * Where the feed places a kilometre of a road for one incident. Kept for a whole kilometre only, as
     * the index has them, and once per incident and kilometre: the latest publication wins.
     */
    void record(String incident, RoadCode road, double km, Point location, Instant seenAt);
}
