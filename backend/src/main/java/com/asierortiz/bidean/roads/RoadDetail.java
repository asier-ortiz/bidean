package com.asierortiz.bidean.roads;

import com.asierortiz.bidean.shared.BoundingBox;
import com.asierortiz.bidean.shared.GeoJson.MultiLineStringGeometry;
import com.asierortiz.bidean.shared.RoadNames;
import java.util.List;
import java.util.Map;
import org.jspecify.annotations.Nullable;

/**
 * One road, as its page needs it: what the catalogue lists, plus where the road is. The extent is left
 * out of the catalogue, where it would weigh more than the rest of each entry.
 *
 * @param bounds the rectangle around the road's course, known kilometre points and cameras, with a
 *     margin; null when none of them has a position
 * @param trace the road drawn: its course from OpenStreetMap when known, exact at every zoom; else
 *     through its known kilometre points, rough and broken where they are too far apart; null when
 *     neither is known
 * @param traceSource where the trace comes from; null without a trace
 * @param otherNames what else the road is called: the name it had, the official one of a stretch,
 *     or another it goes by today
 * @param townSlugs the slug of the municipality each of {@code towns} is, by its name as it is written
 *     there, to link its page; a place that is not one, such as a village at the end of a lane, is
 *     not among them
 */
record RoadDetail(
        String code,
        String slug,
        @Nullable Double kmFrom,
        @Nullable Double kmTo,
        int activeIncidents,
        int upcomingIncidents,
        int cameras,
        long pastIncidents,
        boolean inHistory,
        List<String> towns,
        @Nullable BoundingBox bounds,
        @Nullable MultiLineStringGeometry trace,
        @Nullable TraceSource traceSource,
        List<RoadNames.OtherName> otherNames,
        Map<String, String> townSlugs) {

    /** Where a road's trace comes from. */
    enum TraceSource {
        /** The road's course in OpenStreetMap: exact. */
        OPENSTREETMAP,
        /** Straight lines between the road's known kilometre points: rough. */
        KILOMETRE_POINTS
    }

    static RoadDetail of(
            Road road,
            @Nullable BoundingBox bounds,
            @Nullable MultiLineStringGeometry trace,
            @Nullable TraceSource traceSource,
            Map<String, String> townSlugs) {
        return new RoadDetail(
                road.code(),
                road.slug(),
                road.kmFrom(),
                road.kmTo(),
                road.activeIncidents(),
                road.upcomingIncidents(),
                road.cameras(),
                road.pastIncidents(),
                road.inHistory(),
                road.towns(),
                bounds,
                trace,
                traceSource,
                RoadNames.of(road.code()),
                townSlugs);
    }
}
