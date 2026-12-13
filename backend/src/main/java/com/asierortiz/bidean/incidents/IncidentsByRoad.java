package com.asierortiz.bidean.incidents;

import java.util.List;

/** Incident figures per road, for the road catalogue. */
public interface IncidentsByRoad {

    /** One entry for every road that has had an incident since ingestion started. */
    List<RoadIncidents> summarize();
}
