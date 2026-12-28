package com.asierortiz.bidean.trips;

import com.asierortiz.bidean.shared.GeoJson.MultiLineStringGeometry;
import com.asierortiz.bidean.shared.TravelDirection;
import java.time.LocalDate;
import java.util.List;
import org.jspecify.annotations.Nullable;

/**
 * A drive between two places, as the roads Bidean knows that it goes along.
 *
 * @param from where it starts
 * @param to where it ends
 * @param routes the ways of making it, the routing engine's first choice first: one, or two when
 *     another goes along other roads; none when no road joins the two places
 * @param mapDate the day the map it was worked out on is of
 */
record Trip(
        Place from,
        Place to,
        List<TripRoute> routes,
        @Nullable LocalDate mapDate) {

    /**
     * One way of making the drive.
     *
     * @param km its length
     * @param minutes what it takes with no traffic, as the routing engine reckons it
     * @param tolls whether it goes along a toll road
     * @param stretches the roads Bidean knows that it goes along, in the order they are driven
     * @param otherKm what it goes along of anything else: streets, slip roads and the roads Bidean
     *     has no page for
     */
    record TripRoute(double km, int minutes, boolean tolls, List<TripStretch> stretches, double otherKm) {}

    /**
     * The part of the drive made along one road.
     *
     * @param road its code
     * @param from the kilometre point at which the drive joins the road; null when the road's
     *     kilometres are not known there, and then it is the road as a whole that is driven
     * @param to the kilometre point at which the drive leaves it; null with {@code from}
     * @param direction the way it is driven, by kilometre points; null with the kilometres
     * @param km how much of the drive is along it
     * @param line the stretch drawn along the road's course, to some ten metres; null where the road's
     *     course is not known, or does not pass by where the drive joins and leaves it
     */
    record TripStretch(
            String road,
            @Nullable Double from,
            @Nullable Double to,
            @Nullable TravelDirection direction,
            double km,
            @Nullable MultiLineStringGeometry line) {}
}
