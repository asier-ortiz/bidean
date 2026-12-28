package com.asierortiz.bidean.history;

/**
 * The kilometre of a road nearest to a point.
 *
 * @param km between two known kilometre points, reckoned along the straight line that joins them
 * @param metres how far the point lies from that line: tens of metres on the road itself, hundreds
 *     where it bends between two kilometre points, and more beyond the last of them, or off the road
 */
public record NearestKilometre(double km, double metres) {}
