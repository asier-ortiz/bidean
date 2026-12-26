package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.shared.RoadCode;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import org.springframework.stereotype.Component;

@Component
class IncidentsNow implements IncidentsInForce {

    private final IncidentRepository incidents;
    private final IncidentPlaces places;
    private final Clock clock;

    IncidentsNow(IncidentRepository incidents, IncidentPlaces places, Clock clock) {
        this.incidents = incidents;
        this.places = places;
        this.clock = clock;
    }

    @Override
    public List<IncidentOpened> on(Set<RoadCode> roads) {
        if (roads.isEmpty()) {
            return List.of();
        }
        Instant now = clock.instant();
        return incidents.findByStatusAndRoadIn(IncidentStatus.ACTIVE, roads).stream()
                .filter(incident -> !incident.validFrom().isAfter(now))
                .map(places::opened)
                .toList();
    }
}
