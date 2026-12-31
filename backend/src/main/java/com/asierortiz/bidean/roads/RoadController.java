package com.asierortiz.bidean.roads;

import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.towns.Province;
import com.asierortiz.bidean.towns.TownAreas;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.ArraySchema;
import io.swagger.v3.oas.annotations.media.Schema;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/{version}/roads")
@Tag(name = "Roads", description = "Roads with incidents or cameras, and the stretch they cover")
class RoadController {

    /** As many roads as a visitor may follow: what a map of their roads asks for at most. */
    static final int MAX_TRACES = 40;

    private final RoadCatalog catalog;
    private final TownAreas towns;

    RoadController(RoadCatalog catalog, TownAreas towns) {
        this.catalog = catalog;
        this.towns = towns;
    }

    @GetMapping(version = "v1")
    @Operation(
            summary = "Every known road, or those of a town or a province",
            description = "In natural order: A-1, A-8, A-15, AP-1… With a town or a province, the roads whose "
                    + "course runs through it; a road that only follows its limit is left out.")
    List<Road> roads(
            @RequestParam(required = false)
                    @Parameter(description = "A town's slug, e.g. bilbao: the roads that run through it")
                    @Nullable String town,
            @RequestParam(required = false)
                    @Parameter(description = "A province's slug, e.g. bizkaia: the roads that run through it")
                    @Nullable String province) {
        if (province != null) {
            return Province.find(province).flatMap(catalog::through).orElseThrow(() -> {
                ProblemDetail problem =
                        ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "No province goes by " + province);
                problem.setTitle("Province not found");
                return new ErrorResponseException(HttpStatus.NOT_FOUND, problem, null);
            });
        }
        if (town == null) {
            return catalog.all();
        }
        return towns.find(town).flatMap(found -> catalog.through(found.slug())).orElseThrow(() -> {
            ProblemDetail problem =
                    ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "No municipality goes by " + town);
            problem.setTitle("Town not found");
            return new ErrorResponseException(HttpStatus.NOT_FOUND, problem, null);
        });
    }

    /**
     * The index changes only when the history is imported, and then hardly at all: an hour in a cache
     * costs nothing, and the browser asks again at most once an hour.
     */
    @GetMapping(path = "/kilometre-points", version = "v1")
    @Operation(
            summary = "Where each road's kilometre points are",
            description = "Learnt from the history: the median position of the incidents published at each"
                    + " kilometre. Enough for a browser to find the roads near the visitor, and at which"
                    + " kilometre, without sending their position anywhere.")
    ResponseEntity<List<RoadKilometres>> kilometrePoints() {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ofHours(1)).cachePublic())
                .body(catalog.kilometres());
    }

    /** Courses change with a monthly import: an hour in a cache, as the kilometre points have. */
    @GetMapping(path = "/traces", version = "v1")
    @Operation(
            summary = "Where several roads run, to draw them on one map",
            description = "Each road's course, or else the line through its kilometre points, without the"
                    + " vertices that move it less than some ten metres: about half the weight of the"
                    + " trace a road's own answer carries. Of a road asked for between two kilometre"
                    + " points, that stretch alone: its course there, and the line through its kilometre"
                    + " points where the map does not hold the road; when less than half of it can be"
                    + " placed, the whole road, with no kilometres in the answer. In the order"
                    + " asked; a road that is not in the catalogue, or that nothing places, is left out. At"
                    + " most " + MAX_TRACES + " roads.")
    ResponseEntity<List<RoadTrace>> traces(
            @RequestParam
                    @Parameter(
                            description = "Road codes, any spelling; with two kilometre points after a colon,"
                                    + " in either order, the stretch between them: AP-8:88.5-103.6",
                            array = @ArraySchema(schema = @Schema(type = "string", example = "AP-68")))
                    List<RoadStretch> roads) {
        if (roads.size() > MAX_TRACES) {
            ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                    HttpStatus.BAD_REQUEST, "At most " + MAX_TRACES + " roads can be asked for at once");
            problem.setTitle("Too many roads");
            throw new ErrorResponseException(HttpStatus.BAD_REQUEST, problem, null);
        }
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ofHours(1)).cachePublic())
                .body(catalog.traces(roads));
    }

    @GetMapping(path = "/{code}", version = "v1")
    @Operation(summary = "One road", description = "With the rectangle it lies in, to frame it on a map")
    RoadDetail road(
            @PathVariable
                    @Parameter(
                            description = "Road code, any spelling: A-1, ap-68, N-I",
                            schema = @Schema(type = "string", example = "AP-68"))
                    RoadCode code) {
        return catalog.detail(code).orElseThrow(() -> notFound(code));
    }

    private static ErrorResponseException notFound(RoadCode code) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                HttpStatus.NOT_FOUND, "No incident or camera has ever been seen on " + code);
        problem.setTitle("Road not found");
        return new ErrorResponseException(HttpStatus.NOT_FOUND, problem, null);
    }
}
