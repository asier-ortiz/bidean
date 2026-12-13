package com.asierortiz.bidean.incidents;

/** The publisher edited an active incident (new location, impact or planned end). */
public record IncidentUpdated(String incidentId, int version) {}
