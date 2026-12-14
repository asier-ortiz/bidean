package com.asierortiz.bidean.history;

import com.asierortiz.bidean.shared.RoadCode;

/**
 * One kilometre point of the index: where the incidents published at that kilometre of the road are,
 * by their median position.
 *
 * @param longitude WGS 84
 * @param latitude WGS 84
 */
public record KilometreLocation(RoadCode road, int km, double longitude, double latitude) {}
