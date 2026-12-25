package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.shared.TravelDirection;
import java.time.Instant;
import org.jspecify.annotations.Nullable;

/**
 * An incident appeared in the live feed, or came back after it had been cleared. It is also the shape
 * an incident in force is told in to whoever asks for them ({@link IncidentsInForce}): on its own it
 * says what happened, where and which way.
 *
 * @param direction the destination the feed names, as the feed writes it, e.g. {@code BILBAO}
 * @param travelDirection which way along the road that is; events stored before it existed read as
 *     {@link TravelDirection#UNKNOWN}
 * @param validFrom when the incident started according to the publisher; on the first run after a
 *     deployment every active incident is "opened", so listeners that notify people should look at
 *     this rather than at the time they receive the event
 * @param trafficImpact what it does to traffic, as the feed says it: {@code freeFlow},
 *     {@code congested}, {@code impossible}…; null when the feed does not say, and in events stored
 *     before it existed
 * @param junction on the slip roads of the junction at {@code kmFrom}, not on the road itself; events
 *     stored before it existed read as false, which is why it is not a primitive: Jackson refuses to
 *     read a missing value into one
 * @param towards that destination under the name its own page goes by when it is a municipality
 *     ({@code Irun} for {@code IRÚN}), and as the feed wrote it otherwise ({@code MADRID}); null when the
 *     feed names none, and in events stored before it existed
 * @param town the municipality the incident is in, under the name its page goes by: the one the feed
 *     names, else the one it lies in or starts in; null when neither says, and in events stored before
 *     it existed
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
        @Nullable String trafficImpact,
        Boolean junction,
        @Nullable String towards,
        @Nullable String town) {

    public IncidentOpened {
        if (travelDirection == null) {
            travelDirection = TravelDirection.UNKNOWN;
        }
        if (junction == null) {
            junction = false;
        }
    }

    /**
     * Nothing gets through there, whatever the cause: an accident, a race or roadworks. A junction's
     * slip road that is closed leaves the road itself open.
     */
    public boolean closesRoad() {
        return "impossible".equals(trafficImpact) && !junction;
    }
}
