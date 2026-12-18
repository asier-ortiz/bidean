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
@RequestMapping("/api/{version}/provinces")
@Tag(name = "Provinces", description = "The three provinces of the Basque Country, and the ground each covers")
class ProvinceController {

    /** Their ground changes with the monthly import of the municipalities, and hardly then. */
    private static final CacheControl FOR_AN_HOUR =
            CacheControl.maxAge(Duration.ofHours(1)).cachePublic();
    /**
     * About a hundred metres here: a province fills the map from far above, where a town's twenty
     * metres would be thousands of points nobody could tell apart.
     */
    static final double OUTLINE_DEGREES = 0.001;
    /** Around a province's ground, in degrees (about 2 km). */
    static final double MARGIN = 0.02;

    private final JdbcTownAreas towns;

    ProvinceController(JdbcTownAreas towns) {
        this.towns = towns;
    }

    @GetMapping(path = "/{slug}", version = "v1")
    @Operation(
            summary = "One province",
            description = "With the rectangle it lies in and its limit, to frame it and draw it on a map, and its "
                    + "municipalities. Found under its shorter names too (alava, vizcaya): the answer carries the "
                    + "slug its page goes by.")
    ResponseEntity<ProvinceDetail> province(
            @PathVariable @Parameter(description = "The province's slug: araba-alava, bizkaia or gipuzkoa")
                    String slug) {
        Province province = Province.find(slug).orElseThrow(() -> notFound(slug));
        var area = towns.area(province).orElseThrow(() -> notFound(slug));
        return ResponseEntity.ok()
                .cacheControl(FOR_AN_HOUR)
                .body(new ProvinceDetail(
                        province.slug(),
                        province,
                        Limits.around(area, MARGIN),
                        Limits.outline(area, OUTLINE_DEGREES),
                        towns.entries(province).stream().map(ProvinceTown::of).toList()));
    }

    private static ErrorResponseException notFound(String slug) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "No province goes by " + slug);
        problem.setTitle("Province not found");
        return new ErrorResponseException(HttpStatus.NOT_FOUND, problem, null);
    }

    /**
     * @param slug the province's name in page URLs
     * @param bounds the rectangle around the province's ground, with a margin
     * @param outline the province's limit, a line for each stretch of ground and each hole in it,
     *     simplified to some hundred metres: the ground of its municipalities together, so an enclave
     *     another province holds within it is a hole
     * @param towns its municipalities, by name
     */
    record ProvinceDetail(
            String slug,
            Province province,
            BoundingBox bounds,
            MultiLineStringGeometry outline,
            List<ProvinceTown> towns) {}

    /**
     * @param slug the town's name in page URLs
     * @param population inhabitants, when OpenStreetMap says
     */
    record ProvinceTown(String slug, String name, @Nullable Integer population) {
        static ProvinceTown of(Entry entry) {
            return new ProvinceTown(entry.town().slug(), entry.town().name(), entry.population());
        }
    }
}
