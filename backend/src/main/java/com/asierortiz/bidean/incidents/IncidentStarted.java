package com.asierortiz.bidean.incidents;

/**
 * An incident announced ahead has begun: roadworks or a race published days before, whose start time
 * has now passed. It was "opened" when it was announced, which was not news yet; this is when it is.
 *
 * @param incident the incident as it stands now, in the shape it was announced in
 */
public record IncidentStarted(IncidentOpened incident) {}
