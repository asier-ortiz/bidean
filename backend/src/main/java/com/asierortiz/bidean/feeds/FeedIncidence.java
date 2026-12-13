package com.asierortiz.bidean.feeds;

import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.KilometrePoint;
import com.asierortiz.bidean.shared.RoadCode;
import java.time.Instant;
import org.jspecify.annotations.Nullable;

/**
 * An incident from the Open Data Euskadi history, normalised. Fields the publisher left empty or
 * spelled in a way that cannot be read are null; deciding whether such a record is usable is up to
 * the caller.
 *
 * @param sourceId the publisher: 1 is the Basque Traffic Directorate, 5 to 7 are city councils
 * @param id the publisher's id, unique only within that publisher
 * @param rawType the type as published, e.g. {@code Seguridad vial}
 * @param bulletin true for the status bulletins published alongside incidents (mountain passes,
 *     winter road sections): they describe a state twice a day rather than something that happened
 * @param startedAt when it started; the API gives local time, converted here
 */
public record FeedIncidence(
        String sourceId,
        String id,
        IncidentType type,
        @Nullable String rawType,
        @Nullable String cause,
        @Nullable String level,
        boolean bulletin,
        @Nullable RoadCode road,
        @Nullable KilometrePoint from,
        @Nullable KilometrePoint to,
        @Nullable String direction,
        @Nullable String municipality,
        @Nullable String province,
        @Nullable Instant startedAt,
        @Nullable FeedPosition position) {}
