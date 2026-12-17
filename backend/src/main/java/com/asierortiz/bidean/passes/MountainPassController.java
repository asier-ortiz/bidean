package com.asierortiz.bidean.passes;

import com.asierortiz.bidean.shared.RoadCode;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import org.jspecify.annotations.Nullable;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/{version}/passes")
@Tag(name = "Mountain passes", description = "The state of the Basque Country's mountain passes")
class MountainPassController {

    /**
     * A bulletin older than this is out of date: in season one comes at least twice a day, and out of
     * season there is none.
     */
    static final Duration FRESH_FOR = Duration.ofHours(36);

    private final JdbcMountainPasses passes;
    private final Clock clock;

    MountainPassController(JdbcMountainPasses passes, Clock clock) {
        this.passes = passes;
        this.clock = clock;
    }

    @GetMapping(version = "v1")
    @Operation(
            summary = "The mountain passes, as the latest bulletin says",
            description = "The most restrictive first. Empty out of season, or when the latest bulletin is"
                    + " over 36 hours old.")
    List<MountainPass> passes(
            @RequestParam(required = false)
                    @Parameter(
                            description = "Road code, any spelling",
                            schema = @Schema(type = "string", example = "BI-623"))
                    @Nullable RoadCode road) {
        return passes.reportedSince(clock.instant().minus(FRESH_FOR), road);
    }
}
