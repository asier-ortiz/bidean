package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.RoadCode;
import java.time.Duration;
import java.time.Instant;
import org.jspecify.annotations.Nullable;

/**
 * An incident left the live feed.
 *
 * @param clearedAt publication time of the first snapshot it was missing from
 * @param duration from its start to {@code clearedAt}
 */
public record IncidentCleared(
        String incidentId, IncidentType type, @Nullable RoadCode road, Instant clearedAt, Duration duration) {}
