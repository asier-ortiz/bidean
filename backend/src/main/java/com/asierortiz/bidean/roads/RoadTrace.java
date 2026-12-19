package com.asierortiz.bidean.roads;

import com.asierortiz.bidean.shared.GeoJson.MultiLineStringGeometry;

/**
 * A road and the line to draw it with among others on one map: its course, or else the line through
 * its kilometre points, with the vertices a small map does not show taken out. A road's own page
 * draws it whole ({@link RoadDetail}); this is for a map of several, where each is a thin line.
 *
 * @param code the road, as the catalogue spells it
 * @param trace where it runs
 */
record RoadTrace(String code, MultiLineStringGeometry trace) {}
