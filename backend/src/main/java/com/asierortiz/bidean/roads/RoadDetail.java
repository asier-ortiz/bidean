package com.asierortiz.bidean.roads;

import com.asierortiz.bidean.shared.BoundingBox;
import com.asierortiz.bidean.shared.GeoJson.MultiLineStringGeometry;
import java.util.List;
import org.jspecify.annotations.Nullable;

/**
 * One road, as its page needs it: what the catalogue lists, plus where the road is. The extent is left
 * out of the catalogue, where it would weigh more than the rest of each entry.
 *
 * @param bounds the rectangle around the road's known kilometre points and cameras, with a margin; null
 *     when none of them has a position
 * @param trace the road drawn through its known kilometre points, broken where they are too far apart:
 *     rough, but whole, where the base map leaves pieces out when zoomed out; null when the kilometre
 *     index does not know the road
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
        List<String> towns,
        @Nullable BoundingBox bounds,
        @Nullable MultiLineStringGeometry trace) {

    static RoadDetail of(Road road, @Nullable BoundingBox bounds, @Nullable MultiLineStringGeometry trace) {
        return new RoadDetail(
                road.code(),
                road.slug(),
                road.kmFrom(),
                road.kmTo(),
                road.activeIncidents(),
                road.upcomingIncidents(),
                road.cameras(),
                road.pastIncidents(),
                road.towns(),
                bounds,
                trace);
    }
}
