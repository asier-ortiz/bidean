package com.asierortiz.bidean.history;

import com.asierortiz.bidean.shared.RoadCode;
import java.util.List;
import java.util.Optional;
import org.locationtech.jts.geom.Envelope;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.MultiLineString;
import org.locationtech.jts.geom.Point;

/**
 * Where the kilometre points of each road are, learnt from the history: the median position of the
 * incidents published at each kilometre. It places what the live feed publishes without coordinates,
 * and draws a stretch along the road instead of as a straight line between its ends.
 */
public interface KilometreIndex {

    /** The position of a kilometre point, between the two nearest known ones; empty when too far from any. */
    Optional<Point> locate(RoadCode road, double km);

    /**
     * The kilometre of a road nearest to a point, in WGS 84, and how far from it the point lies: the
     * other way round from {@link #locate}. However far: it is for whoever asks to say whether the
     * point is on the road. Empty when no kilometre point of the road is known.
     */
    Optional<NearestKilometre> kilometreAt(RoadCode road, Point point);

    /** The road between two kilometre points, through every known one in between; empty when there are gaps. */
    Optional<LineString> trace(RoadCode road, double from, double to);

    /** The rectangle around every known kilometre point of a road; empty when none is known. */
    Optional<Envelope> extent(RoadCode road);

    /**
     * The whole road through its known kilometre points, broken wherever two of them are too far apart
     * to be joined; empty when no two points can be.
     */
    Optional<MultiLineString> outline(RoadCode road);

    /** Every known kilometre point: road by road in natural order, and by kilometre within each road. */
    List<KilometreLocation> points();
}
