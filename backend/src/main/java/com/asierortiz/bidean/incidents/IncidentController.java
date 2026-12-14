package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.history.KilometreIndex;
import com.asierortiz.bidean.shared.BoundingBox;
import com.asierortiz.bidean.shared.GeoJson.Feature;
import com.asierortiz.bidean.shared.GeoJson.FeatureCollection;
import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.shared.TravelDirection;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.LineString;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/{version}/incidents")
@Tag(name = "Incidents", description = "Incidents from the live DATEX II feed")
class IncidentController {

    private final IncidentRepository incidents;
    private final KilometreIndex kilometres;
    private final IncidentDurations durations;
    private final TravelDirections directions;
    private final Clock clock;

    IncidentController(
            IncidentRepository incidents,
            KilometreIndex kilometres,
            IncidentDurations durations,
            TravelDirections directions,
            Clock clock) {
        this.incidents = incidents;
        this.kilometres = kilometres;
        this.durations = durations;
        this.directions = directions;
        this.clock = clock;
    }

    @GetMapping(path = "/active", version = "v1")
    @Operation(
            summary = "Incidents active right now",
            description = "GeoJSON features, newest first. Incidents whose position is unknown have a null geometry "
                    + "but still carry their road and kilometres. The feed also announces planned works and events "
                    + "days ahead; those are left out unless includeUpcoming is set. Filters combine.")
    FeatureCollection<IncidentProperties> activeIncidents(
            @RequestParam(required = false)
                    @Parameter(
                            description = "Road code, any spelling: A-1, ap-68, N-I",
                            schema = @Schema(type = "string", example = "AP-68"))
                    @Nullable RoadCode road,
            @RequestParam(required = false)
                    @Parameter(
                            description = "Viewport: minLon,minLat,maxLon,maxLat (WGS 84)",
                            schema = @Schema(type = "string", example = "-2.75,42.80,-2.60,42.90"))
                    @Nullable BoundingBox bbox,
            @RequestParam(defaultValue = "false")
                    @Parameter(description = "Also return planned works and events that have not started yet")
                    boolean includeUpcoming) {
        Instant now = clock.instant();
        List<Incident> found;
        if (road != null) {
            found = incidents.findByStatusAndRoadOrderByKmFromAsc(IncidentStatus.ACTIVE, road);
            if (bbox != null) {
                found = found.stream()
                        .filter(incident -> within(incident, bbox))
                        .toList();
            }
        } else if (bbox != null) {
            found = incidents.findActiveWithin(bbox.minLon(), bbox.minLat(), bbox.maxLon(), bbox.maxLat());
        } else {
            found = incidents.findByStatus(IncidentStatus.ACTIVE);
        }
        return FeatureCollection.of(found.stream()
                .filter(incident -> includeUpcoming || !incident.validFrom().isAfter(now))
                .sorted(Comparator.comparing(Incident::validFrom).reversed())
                .map(incident -> feature(incident, now))
                .toList());
    }

    @GetMapping(path = "/{id}", version = "v1")
    @Operation(summary = "One incident, active or cleared")
    Feature<IncidentProperties> incident(@PathVariable String id) {
        Instant now = clock.instant();
        return incidents.findById(id).map(incident -> feature(incident, now)).orElseThrow(() -> notFound(id));
    }

    @GetMapping(path = "/durations", version = "v1")
    @Operation(
            summary = "How long incidents usually last",
            description =
                    "Median and 75th percentile, in minutes, from the start the publisher gives to the publication "
                            + "the incident first went missing from, over the incidents cleared since live ingestion began. "
                            + "Each type carries its sample size: with few incidents the figures say little.")
    List<IncidentDurations.TypicalDuration> durations(
            @RequestParam(required = false)
                    @Parameter(
                            description = "Road code, any spelling: A-1, ap-68, N-I; every road when absent",
                            schema = @Schema(type = "string", example = "AP-68"))
                    @Nullable RoadCode road) {
        return durations.byType(road);
    }

    private static boolean within(Incident incident, BoundingBox bbox) {
        return incident.geometry() != null
                && bbox.envelope().intersects(incident.geometry().getEnvelopeInternal());
    }

    /**
     * The incident with the best position known: as published; traced along the road when the feed only
     * gives the two ends of a stretch; or estimated from its kilometre when it gives no coordinates.
     */
    private Feature<IncidentProperties> feature(Incident incident, Instant now) {
        org.locationtech.jts.geom.Geometry geometry = incident.geometry();
        PositionSource position = geometry == null ? null : PositionSource.PUBLISHED;
        RoadCode road = incident.road();
        Double from = incident.kmFrom();
        Double to = incident.kmTo();
        if (road != null && from != null) {
            if (geometry instanceof LineString line && line.getNumPoints() == 2 && to != null) {
                var traced = kilometres.trace(road, from, to);
                if (traced.isPresent()) {
                    geometry = traced.get();
                    position = PositionSource.TRACED;
                }
            } else if (geometry == null) {
                var estimated = to == null
                        ? kilometres.locate(road, from).map(org.locationtech.jts.geom.Geometry.class::cast)
                        : kilometres
                                .trace(road, from, to)
                                .map(org.locationtech.jts.geom.Geometry.class::cast)
                                .or(() -> kilometres.locate(road, from));
                if (estimated.isPresent()) {
                    geometry = estimated.get();
                    position = PositionSource.ESTIMATED;
                }
            }
        }
        return Feature.of(
                incident.id(), geometry, IncidentProperties.of(incident, now, position, directions.of(incident)));
    }

    /** Where an incident's geometry comes from. */
    enum PositionSource {
        /** As the feed gives it. */
        PUBLISHED,
        /** The feed's two ends, joined along the road through the kilometre index. */
        TRACED,
        /** The feed gives no coordinates; placed at its kilometres through the kilometre index. */
        ESTIMATED
    }

    private static ErrorResponseException notFound(String id) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "No incident with id " + id);
        problem.setTitle("Incident not found");
        return new ErrorResponseException(HttpStatus.NOT_FOUND, problem, null);
    }

    /**
     * @param detail the publisher's own sub-type, e.g. {@code brokenDownVehicle}
     * @param kmFrom kilometre point, or start of the stretch
     * @param kmTo end of the stretch, null for a single point
     * @param direction named direction of travel, e.g. {@code BILBAO}
     * @param travelDirection which way along the road that is, by kilometre points
     * @param validUntil planned end, for works and events
     * @param upcoming planned to start later: works or an event announced in advance
     * @param clearedAt when the incident left the feed, for cleared ones
     * @param position where the geometry comes from; null when there is none
     */
    record IncidentProperties(
            IncidentType type,
            String detail,
            @Nullable String road,
            @Nullable Double kmFrom,
            @Nullable Double kmTo,
            @Nullable String direction,
            TravelDirection travelDirection,
            @Nullable String municipality,
            @Nullable String province,
            @Nullable String trafficImpact,
            Instant validFrom,
            @Nullable Instant validUntil,
            boolean upcoming,
            IncidentStatus status,
            Instant firstSeenAt,
            Instant lastSeenAt,
            @Nullable Instant clearedAt,
            @Nullable PositionSource position) {

        static IncidentProperties of(
                Incident incident, Instant now, @Nullable PositionSource position, TravelDirection travelDirection) {
            return new IncidentProperties(
                    incident.type(),
                    incident.detail(),
                    incident.road() == null ? null : incident.road().value(),
                    incident.kmFrom(),
                    incident.kmTo(),
                    incident.direction(),
                    travelDirection,
                    incident.municipality(),
                    incident.province(),
                    incident.trafficImpact(),
                    incident.validFrom(),
                    incident.validUntil(),
                    incident.validFrom().isAfter(now),
                    incident.status(),
                    incident.firstSeenAt(),
                    incident.lastSeenAt(),
                    incident.clearedAt(),
                    position);
        }
    }
}
