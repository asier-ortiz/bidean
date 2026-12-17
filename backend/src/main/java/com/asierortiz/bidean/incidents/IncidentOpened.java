package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.shared.TravelDirection;
import java.time.Instant;
import org.jspecify.annotations.Nullable;

/**
 * An incident appeared in the live feed, or came back after it had been cleared.
 *
 * @param direction the destination the feed names, e.g. {@code BILBAO}
 * @param travelDirection which way along the road that is; events stored before it existed read as
 *     {@link TravelDirection#UNKNOWN}
 * @param validFrom when the incident started according to the publisher; on the first run after a
 *     deployment every active incident is "opened", so listeners that notify people should look at
 *     this rather than at the time they receive the event
 * @param trafficImpact what it does to traffic, as the feed says it: {@code freeFlow},
 *     {@code congested}, {@code impossible}…; null when the feed does not say, and in events stored
 *     before it existed
 */
public record IncidentOpened(
        String incidentId,
        IncidentType type,
        @Nullable RoadCode road,
        @Nullable Double kmFrom,
        @Nullable Double kmTo,
        @Nullable String direction,
        TravelDirection travelDirection,
        Instant validFrom,
        @Nullable String trafficImpact) {

    public IncidentOpened {
        if (travelDirection == null) {
            travelDirection = TravelDirection.UNKNOWN;
        }
    }

    /** Nothing gets through there, whatever the cause: an accident, a race or roadworks. */
    public boolean closesRoad() {
        return "impossible".equals(trafficImpact);
    }
}
