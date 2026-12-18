package com.asierortiz.bidean.towns;

import com.asierortiz.bidean.shared.BoundingBox;
import com.asierortiz.bidean.shared.GeoJson.MultiLineStringGeometry;
import java.util.ArrayList;
import java.util.List;
import org.locationtech.jts.geom.Envelope;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.MultiPolygon;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.geom.PrecisionModel;
import org.locationtech.jts.simplify.DouglasPeuckerSimplifier;

/** A ground as a map needs it: the rectangle that frames it, and its limit as lines. */
final class Limits {

    private static final GeometryFactory WGS84 = new GeometryFactory(new PrecisionModel(), 4326);

    private Limits() {}

    /** The rectangle around a ground with a margin, in degrees, so that its limit is not drawn on the map's edge. */
    static BoundingBox around(MultiPolygon area, double margin) {
        Envelope extent = new Envelope(area.getEnvelopeInternal());
        extent.expandBy(margin);
        return new BoundingBox(
                round(extent.getMinX()), round(extent.getMinY()), round(extent.getMaxX()), round(extent.getMaxY()));
    }

    /**
     * The limit of a ground, a line for each stretch of it and each hole in it, simplified to a
     * tolerance in degrees.
     */
    static MultiLineStringGeometry outline(MultiPolygon area, double tolerance) {
        List<LineString> rings = new ArrayList<>();
        for (int i = 0; i < area.getNumGeometries(); i++) {
            Polygon polygon = (Polygon) area.getGeometryN(i);
            rings.add(simplified(polygon.getExteriorRing(), tolerance));
            for (int hole = 0; hole < polygon.getNumInteriorRing(); hole++) {
                rings.add(simplified(polygon.getInteriorRingN(hole), tolerance));
            }
        }
        MultiLineStringGeometry outline = MultiLineStringGeometry.from(WGS84.createMultiLineString(
                rings.stream().filter(ring -> ring.getNumPoints() >= 2).toArray(LineString[]::new)));
        if (outline == null) {
            throw new IllegalStateException("A ground without a limit");
        }
        return outline;
    }

    private static LineString simplified(LineString ring, double tolerance) {
        return DouglasPeuckerSimplifier.simplify(ring, tolerance) instanceof LineString line && line.getNumPoints() >= 4
                ? line
                : ring;
    }

    /** To a tenth of a metre or so: more digits would only be the noise of the arithmetic. */
    private static double round(double degrees) {
        return Math.round(degrees * 1e6) / 1e6;
    }
}
