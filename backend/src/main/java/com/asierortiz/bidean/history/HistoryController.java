package com.asierortiz.bidean.history;

import com.asierortiz.bidean.history.HistoryStatistics.Coverage;
import com.asierortiz.bidean.history.HistoryStatistics.Overview;
import com.asierortiz.bidean.history.HistoryStatistics.Period;
import com.asierortiz.bidean.history.HistoryStatistics.RoadHistory;
import com.asierortiz.bidean.shared.GeoJson.Feature;
import com.asierortiz.bidean.shared.GeoJson.FeatureCollection;
import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.RoadCode;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Clock;
import java.time.LocalDate;
import org.jspecify.annotations.Nullable;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/{version}/history")
@Tag(name = "History", description = "What the Traffic Directorate's incident history says")
class HistoryController {

    private final HistoryStatistics statistics;
    private final Clock clock;

    HistoryController(HistoryStatistics statistics, Clock clock) {
        this.statistics = statistics;
        this.clock = clock;
    }

    @GetMapping(path = "/coverage", version = "v1")
    @Operation(
            summary = "Which days the history covers",
            description = "First and last day with incidents, and the gaps: runs of a week or more in which the "
                    + "publisher published nothing at all.")
    Coverage historyCoverage() {
        return statistics.coverage();
    }

    @GetMapping(path = "/roads/{road}", version = "v1")
    @Operation(
            summary = "A road's history",
            description = "Incidents by kilometre, by weekday and hour (roadworks left out) and by month. The period "
                    + "defaults to the last 365 days.")
    RoadHistory roadHistory(
            @PathVariable
                    @Parameter(
                            description = "Road code, any spelling: A-1, ap-68, N-I",
                            schema = @Schema(type = "string", example = "AP-68"))
                    RoadCode road,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) @Nullable LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) @Nullable LocalDate to) {
        return statistics.road(road, period(from, to));
    }

    @GetMapping(path = "/overview", version = "v1")
    @Operation(
            summary = "The Basque Country's history",
            description = "Incidents per day, by weekday and hour, by type and the roads with most of them. The type "
                    + "filters everything but the counts by type; the period defaults to the last 365 days.")
    Overview historyOverview(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) @Nullable LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) @Nullable LocalDate to,
            @RequestParam(required = false) @Nullable IncidentType type) {
        return statistics.overview(period(from, to), type);
    }

    @GetMapping(path = "/hexagons", version = "v1")
    @Operation(
            summary = "Where incidents happen",
            description = "Counts on a grid of hexagons 2.5 km across, as GeoJSON polygons; empty cells are left out.")
    FeatureCollection<HexagonProperties> historyHexagons(
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) @Nullable LocalDate from,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) @Nullable LocalDate to,
            @RequestParam(required = false) @Nullable IncidentType type) {
        var hexagons = statistics.hexagons(period(from, to), type);
        return FeatureCollection.of(java.util.stream.IntStream.range(0, hexagons.size())
                .mapToObj(i -> Feature.of(
                        Integer.toString(i),
                        hexagons.get(i).cell(),
                        new HexagonProperties(hexagons.get(i).count())))
                .toList());
    }

    private Period period(@Nullable LocalDate from, @Nullable LocalDate to) {
        LocalDate end = to != null ? to : LocalDate.ofInstant(clock.instant(), HistoryImports.BASQUE_TIME);
        LocalDate start = from != null ? from : end.minusDays(364);
        if (start.isAfter(end)) {
            ProblemDetail problem =
                    ProblemDetail.forStatusAndDetail(HttpStatus.BAD_REQUEST, "The period ends before it starts");
            problem.setTitle("Invalid period");
            throw new ErrorResponseException(HttpStatus.BAD_REQUEST, problem, null);
        }
        return new Period(start, end);
    }

    record HexagonProperties(int count) {}
}
