package com.asierortiz.bidean.towns;

import com.asierortiz.bidean.shared.BoundingBox;
import com.asierortiz.bidean.shared.GeoJson.MultiLineStringGeometry;
import com.asierortiz.bidean.towns.TownIndex.Entry;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Duration;
import java.util.List;
import org.jspecify.annotations.Nullable;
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
            return new TownDetail(
                    town.slug(),
                    town.name(),
                    town.otherNames(),
                    town.province(),
                    Limits.around(entry.area(), MARGIN),
                    Limits.outline(entry.area(), OUTLINE_DEGREES));
        }
    }
}
