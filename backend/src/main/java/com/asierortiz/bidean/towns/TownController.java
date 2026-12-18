package com.asierortiz.bidean.towns;

import com.asierortiz.bidean.shared.BoundingBox;
import com.asierortiz.bidean.shared.GeoJson.MultiLineStringGeometry;
import com.asierortiz.bidean.towns.TownIndex.Entry;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Duration;
import java.util.ArrayList;
import java.util.List;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Envelope;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.MultiPolygon;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.geom.PrecisionModel;
import org.locationtech.jts.simplify.DouglasPeuckerSimplifier;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/{version}/towns")
@Tag(name = "Towns", description = "The municipalities of the Basque Country, and the ground each covers")
class TownController {

    /** They change with the monthly import, and hardly then: an hour in a cache costs nothing. */
    private static final CacheControl FOR_AN_HOUR =
            CacheControl.maxAge(Duration.ofHours(1)).cachePublic();

    /** About twenty metres here: a limit drawn on a map of the whole town needs no more. */
    static final double OUTLINE_DEGREES = 0.0002;

    /** Around a town's ground, in degrees (about 500 m), so that its limit is not drawn on the map's edge. */
    static final double MARGIN = 0.005;

    private static final GeometryFactory WGS84 = new GeometryFactory(new PrecisionModel(), 4326);

    private final JdbcTownAreas towns;

    TownController(JdbcTownAreas towns) {
        this.towns = towns;
    }

    @GetMapping(version = "v1")
    @Operation(
            summary = "Every municipality",
            description = "By name. Enough to search them and to tell which one a name means: the incidents, "
                    + "cameras and roads of each are asked for with its slug.")
    ResponseEntity<List<TownSummary>> towns() {
        return ResponseEntity.ok()
                .cacheControl(FOR_AN_HOUR)
                .body(towns.entries().stream().map(TownSummary::of).toList());
    }

    @GetMapping(path = "/{slug}", version = "v1")
    @Operation(
            summary = "One municipality",
            description = "With the rectangle it lies in and its limit, to frame it and draw it on a map. Found "
                    + "under its shorter slugs too: the answer carries the one its page goes by.")
    ResponseEntity<TownDetail> town(
            @PathVariable @Parameter(description = "The town's slug, e.g. donostia-san-sebastian, or donostia")
                    String slug) {
        Entry entry = towns.entry(slug).orElseThrow(() -> notFound(slug));
        return ResponseEntity.ok().cacheControl(FOR_AN_HOUR).body(TownDetail.of(entry));
    }

    private static ErrorResponseException notFound(String slug) {
        ProblemDetail problem =
                ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "No municipality goes by " + slug);
        problem.setTitle("Town not found");
        return new ErrorResponseException(HttpStatus.NOT_FOUND, problem, null);
    }

    /**
     * @param slug the town's name in page URLs
     * @param name the name it goes by
     * @param otherNames what else it is or was called, to search it by; not shown as its name
     * @param aliases the other slugs it is found under: those names, and each name of a bilingual one
     * @param population inhabitants, when OpenStreetMap says: which of two towns a search means first
     */
    record TownSummary(
            String slug,
            String name,
            List<String> otherNames,
            Province province,
            List<String> aliases,
            @Nullable Integer population) {

        static TownSummary of(Entry entry) {
            Town town = entry.town();
            return new TownSummary(
                    town.slug(), town.name(), town.otherNames(), town.province(), entry.aliases(), entry.population());
        }
    }

    /**
     * @param bounds the rectangle around the town's ground, with a margin
     * @param outline the town's limit, a line for each stretch of ground and each hole in it, simplified
     *     to some twenty metres
     */
    record TownDetail(
            String slug,
            String name,
            List<String> otherNames,
            Province province,
            BoundingBox bounds,
            MultiLineStringGeometry outline) {

        static TownDetail of(Entry entry) {
            Town town = entry.town();
            Envelope extent = new Envelope(entry.area().getEnvelopeInternal());
            extent.expandBy(MARGIN);
            return new TownDetail(
                    town.slug(),
                    town.name(),
                    town.otherNames(),
                    town.province(),
                    new BoundingBox(
                            round(extent.getMinX()),
                            round(extent.getMinY()),
                            round(extent.getMaxX()),
                            round(extent.getMaxY())),
                    outline(entry.area()));
        }

        private static MultiLineStringGeometry outline(MultiPolygon area) {
            List<LineString> rings = new ArrayList<>();
            for (int i = 0; i < area.getNumGeometries(); i++) {
                Polygon polygon = (Polygon) area.getGeometryN(i);
                rings.add(simplified(polygon.getExteriorRing()));
                for (int hole = 0; hole < polygon.getNumInteriorRing(); hole++) {
                    rings.add(simplified(polygon.getInteriorRingN(hole)));
                }
            }
            MultiLineStringGeometry outline = MultiLineStringGeometry.from(WGS84.createMultiLineString(
                    rings.stream().filter(ring -> ring.getNumPoints() >= 2).toArray(LineString[]::new)));
            if (outline == null) {
                throw new IllegalStateException("A town without a limit");
            }
            return outline;
        }

        private static LineString simplified(LineString ring) {
            return DouglasPeuckerSimplifier.simplify(ring, OUTLINE_DEGREES) instanceof LineString line
                            && line.getNumPoints() >= 4
                    ? line
                    : ring;
        }

        /** To a tenth of a metre or so: more digits would only be the noise of the arithmetic. */
        private static double round(double degrees) {
            return Math.round(degrees * 1e6) / 1e6;
        }
    }
}
