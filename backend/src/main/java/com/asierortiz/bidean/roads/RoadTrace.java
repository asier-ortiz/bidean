package com.asierortiz.bidean.roads;

import com.asierortiz.bidean.shared.GeoJson.MultiLineStringGeometry;
import org.jspecify.annotations.Nullable;

/**
 * A road and the line to draw it with among others on one map: its course, or else the line through
 * its kilometre points, with the vertices a small map does not show taken out. A road's own page
 * draws it whole ({@link RoadDetail}); this is for a map of several, where each is a thin line, and
 * of a road its visitor follows part of it is that part alone.
 *
 * @param code the road, as the catalogue spells it
 * @param from the lower kilometre point of the stretch the line is of; null when it is the whole
 *     road's, asked for whole or because nothing places the stretch asked for along it
 * @param to the higher one; null with {@code from}
 * @param trace where it runs
 */
record RoadTrace(
        String code, @Nullable Double from, @Nullable Double to, MultiLineStringGeometry trace) {}
