package com.asierortiz.bidean.incidents;

public enum IncidentStatus {

    /** In the latest DATEX publication (or missing from just one). */
    ACTIVE,

    /** Gone from the feed; the incident is kept for its duration and history. */
    CLEARED
}
