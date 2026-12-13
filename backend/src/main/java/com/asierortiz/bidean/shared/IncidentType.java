package com.asierortiz.bidean.shared;

/**
 * What happened on the road, in Bidean's own vocabulary. Each feed has its own taxonomy (DATEX
 * record types, the Spanish categories of Open Data Euskadi with their spelling variants); they are
 * all mapped onto these values.
 */
public enum IncidentType {
    ACCIDENT,
    BREAKDOWN,
    OBSTRUCTION,
    ROADWORKS,
    EVENT,
    WEATHER,
    CONGESTION,
    CLOSURE,
    OTHER;

    /** Planned works and events are known in advance; alerts treat them differently from the rest. */
    public boolean isPlanned() {
        return this == ROADWORKS || this == EVENT;
    }
}
