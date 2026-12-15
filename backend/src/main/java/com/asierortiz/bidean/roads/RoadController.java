package com.asierortiz.bidean.roads;

import com.asierortiz.bidean.shared.RoadCode;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Duration;
import java.util.List;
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
@RequestMapping("/api/{version}/roads")
@Tag(name = "Roads", description = "Roads with incidents or cameras, and the stretch they cover")
class RoadController {

    private final RoadCatalog catalog;

    RoadController(RoadCatalog catalog) {
        this.catalog = catalog;
    }

    @GetMapping(version = "v1")
    @Operation(summary = "Every known road", description = "In natural order: A-1, A-8, A-15, AP-1…")
    List<Road> roads() {
        return catalog.all();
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

    /** Drawn from the same index as the kilometre points, so it changes as seldom and is cached as long. */
    @GetMapping(path = "/outlines", version = "v1")
    @Operation(
            summary = "Every road drawn through its kilometre points",
            description = "GeoJSON, one MultiLineString per road the kilometre index knows, broken where its"
                    + " known points are too far apart: rough, but there at any zoom, where the base map only"
                    + " names the main roads until zoomed in close.")
    ResponseEntity<RoadOutlines> outlines() {
        return ResponseEntity.ok()
                .cacheControl(CacheControl.maxAge(Duration.ofHours(1)).cachePublic())
                .body(catalog.outlines());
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
