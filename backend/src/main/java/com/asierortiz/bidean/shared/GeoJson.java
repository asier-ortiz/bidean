package com.asierortiz.bidean.shared;

import io.swagger.v3.oas.annotations.media.Schema;
import java.util.Arrays;
import java.util.List;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.MultiLineString;
import org.locationtech.jts.geom.Point;

/**
 * The few GeoJSON shapes the API returns (RFC 7946), as plain records so that the OpenAPI document
 * describes them exactly and the generated web client gets real types. Coordinates are
 * {@code [longitude, latitude]} in WGS 84.
 */
public final class GeoJson {

    private GeoJson() {}

    @Schema(oneOf = {PointGeometry.class, LineStringGeometry.class, PolygonGeometry.class})
    public sealed interface Geometry permits PointGeometry, LineStringGeometry, PolygonGeometry {

        String type();
    }

    public record PointGeometry(
            @Schema(allowableValues = "Point") String type,
            @Schema(description = "[longitude, latitude]") List<Double> coordinates)
            implements Geometry {}

    public record LineStringGeometry(
            @Schema(allowableValues = "LineString") String type,

            @Schema(description = "[[longitude, latitude], ...]")
            List<List<Double>> coordinates)
            implements Geometry {}

    /**
     * Several lines, such as a road drawn through its kilometre points and broken where some are
     * missing. Kept out of {@link Geometry}: no feature has one.
     */
    public record MultiLineStringGeometry(
            @Schema(allowableValues = "MultiLineString") String type,

            @Schema(description = "[[[longitude, latitude], ...], ...]: one list of positions per line")
            List<List<List<Double>>> coordinates) {

        public static @Nullable MultiLineStringGeometry from(@Nullable MultiLineString lines) {
            if (lines == null || lines.isEmpty()) {
                return null;
            }
            List<List<List<Double>>> coordinates = new java.util.ArrayList<>();
            for (int i = 0; i < lines.getNumGeometries(); i++) {
                coordinates.add(Arrays.stream(lines.getGeometryN(i).getCoordinates())
                        .map(GeoJson::position)
                        .toList());
            }
            return new MultiLineStringGeometry("MultiLineString", coordinates);
        }
    }

    /** A polygon without holes, such as a cell of the statistics' hexagon grid. */
    public record PolygonGeometry(
            @Schema(allowableValues = "Polygon") String type,

            @Schema(description = "[[[longitude, latitude], ...]]: one closed ring")
            List<List<List<Double>>> coordinates)
            implements Geometry {}

    /** One feature of a collection; {@code geometry} is null when the position is unknown. */
    public record Feature<P>(
            @Schema(allowableValues = "Feature") String type,
            String id,
            @Nullable Geometry geometry,
            P properties) {

        public static <P> Feature<P> of(
                String id, org.locationtech.jts.geom.@Nullable Geometry geometry, P properties) {
            return new Feature<>("Feature", id, from(geometry), properties);
        }
    }

    public record FeatureCollection<P>(
            @Schema(allowableValues = "FeatureCollection") String type, List<Feature<P>> features) {

        public static <P> FeatureCollection<P> of(List<Feature<P>> features) {
            return new FeatureCollection<>("FeatureCollection", features);
        }
    }

    /** Converts a JTS geometry in SRID 4326; returns null for anything other than a point, line or polygon. */
    public static @Nullable Geometry from(org.locationtech.jts.geom.@Nullable Geometry geometry) {
        return switch (geometry) {
            case Point point when !point.isEmpty() -> new PointGeometry("Point", position(point.getCoordinate()));
            case LineString line
            when !line.isEmpty() ->
                new LineStringGeometry(
                        "LineString",
                        Arrays.stream(line.getCoordinates())
                                .map(GeoJson::position)
                                .toList());
            case org.locationtech.jts.geom.Polygon polygon
            when !polygon.isEmpty() ->
                new PolygonGeometry(
                        "Polygon",
                        List.of(Arrays.stream(polygon.getExteriorRing().getCoordinates())
                                .map(GeoJson::position)
                                .toList()));
            case null, default -> null;
        };
    }

    private static List<Double> position(Coordinate coordinate) {
        return List.of(round(coordinate.x), round(coordinate.y));
    }

    /** Six decimals are about 10 cm, more than any feed's precision. */
    private static double round(double degrees) {
        return Math.round(degrees * 1e6) / 1e6;
    }
}
