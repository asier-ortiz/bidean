package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.shared.BoundingBox;
import com.asierortiz.bidean.shared.GeoJson.Feature;
import com.asierortiz.bidean.shared.GeoJson.FeatureCollection;
import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.RoadCode;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Clock;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import org.jspecify.annotations.Nullable;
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
    private final Clock clock;

    IncidentController(IncidentRepository incidents, Clock clock) {
        this.incidents = incidents;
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

    private static boolean within(Incident incident, BoundingBox bbox) {
        return incident.geometry() != null
                && bbox.envelope().intersects(incident.geometry().getEnvelopeInternal());
    }

    private static Feature<IncidentProperties> feature(Incident incident, Instant now) {
        return Feature.of(incident.id(), incident.geometry(), IncidentProperties.of(incident, now));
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
     * @param validUntil planned end, for works and events
     * @param upcoming planned to start later: works or an event announced in advance
     * @param clearedAt when the incident left the feed, for cleared ones
     */
    record IncidentProperties(
            IncidentType type,
            String detail,
            @Nullable String road,
            @Nullable Double kmFrom,
            @Nullable Double kmTo,
            @Nullable String direction,
            @Nullable String municipality,
            @Nullable String province,
            @Nullable String trafficImpact,
            Instant validFrom,
            @Nullable Instant validUntil,
            boolean upcoming,
            IncidentStatus status,
            Instant firstSeenAt,
            Instant lastSeenAt,
            @Nullable Instant clearedAt) {

        static IncidentProperties of(Incident incident, Instant now) {
            return new IncidentProperties(
                    incident.type(),
                    incident.detail(),
                    incident.road() == null ? null : incident.road().value(),
                    incident.kmFrom(),
                    incident.kmTo(),
                    incident.direction(),
                    incident.municipality(),
                    incident.province(),
                    incident.trafficImpact(),
                    incident.validFrom(),
                    incident.validUntil(),
                    incident.validFrom().isAfter(now),
                    incident.status(),
                    incident.firstSeenAt(),
                    incident.lastSeenAt(),
                    incident.clearedAt());
        }
    }
}
