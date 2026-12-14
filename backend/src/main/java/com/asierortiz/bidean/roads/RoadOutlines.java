package com.asierortiz.bidean.roads;

import com.asierortiz.bidean.shared.GeoJson.MultiLineStringGeometry;
import io.swagger.v3.oas.annotations.media.Schema;
import java.util.List;

/**
 * Every road the kilometre index knows, drawn through its kilometre points, as one GeoJSON feature
 * collection: a map can show any road under the pointer at any zoom, where the base map's tiles only
 * name the main roads until zoomed in close.
 */
record RoadOutlines(
        @Schema(allowableValues = "FeatureCollection") String type, List<RoadOutline> features) {

    static RoadOutlines of(List<RoadOutline> features) {
        return new RoadOutlines("FeatureCollection", features);
    }

    /**
     * One road, broken where its known kilometre points are too far apart to be joined.
     *
     * @param id the road code, as in {@code properties.road}
     */
    record RoadOutline(
            @Schema(allowableValues = "Feature") String type,
            String id,
            MultiLineStringGeometry geometry,
            RoadOutlineProperties properties) {

        static RoadOutline of(String road, MultiLineStringGeometry geometry) {
            return new RoadOutline("Feature", road, geometry, new RoadOutlineProperties(road));
        }
    }

    /** @param road the road code, e.g. {@code AP-68}: map styles filter on properties, not on ids */
    record RoadOutlineProperties(String road) {}
}
