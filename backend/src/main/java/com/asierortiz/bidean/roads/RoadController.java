package com.asierortiz.bidean.roads;

import com.asierortiz.bidean.shared.RoadCode;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.util.List;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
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
