package com.asierortiz.bidean.feeds;

import com.asierortiz.bidean.shared.RoadCode;
import org.locationtech.jts.geom.LineString;

/**
 * One stretch of a road as OpenStreetMap maps it: a way, from one junction or change of its tags to
 * the next. Consecutive ways share the node where they meet.
 *
 * @param line in WGS 84 (SRID 4326)
 */
public record FeedRoadWay(RoadCode road, long way, LineString line) {}
