package com.asierortiz.bidean.incidents;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

/** Incident figures per road, for the road catalogue. */
public interface IncidentsByRoad {

    /** One entry for every road that has had an incident since ingestion started. */
    List<RoadIncidents> summarize();

    /** When the live feed began to be watched: the first sighting of its oldest incident; empty before any. */
    Optional<Instant> watchingSince();
}
