package com.asierortiz.bidean.feeds;

import java.util.List;
import org.locationtech.jts.geom.Point;

/**
 * Which roads a drive between two points goes along, as Bidean's own routing engine works it out
 * from OpenStreetMap (© OpenStreetMap contributors, ODbL).
 */
public interface RouteFeed {

    /**
     * The ways of driving from one point to another, the engine's first choice first: one, or two when
     * it finds another worth telling apart. None when no road joins them.
     *
     * @param from in WGS 84 (SRID 4326)
     * @param to in WGS 84
     * @param avoidTolls keeps the drive off the toll roads
     * @throws FeedUnavailableException when the engine cannot be asked, or does not answer in time
     */
    List<FeedRoute> routes(Point from, Point to, boolean avoidTolls);
}
