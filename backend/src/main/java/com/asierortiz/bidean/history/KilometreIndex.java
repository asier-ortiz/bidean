package com.asierortiz.bidean.history;

import com.asierortiz.bidean.shared.RoadCode;
import java.util.Optional;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.Point;

/**
 * Where the kilometre points of each road are, learnt from the history: the median position of the
 * incidents published at each kilometre. It places what the live feed publishes without coordinates,
 * and draws a stretch along the road instead of as a straight line between its ends.
 */
public interface KilometreIndex {

    /** The position of a kilometre point, between the two nearest known ones; empty when too far from any. */
    Optional<Point> locate(RoadCode road, double km);

    /** The road between two kilometre points, through every known one in between; empty when there are gaps. */
    Optional<LineString> trace(RoadCode road, double from, double to);
}
