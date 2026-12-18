package com.asierortiz.bidean.live;

import com.asierortiz.bidean.incidents.IncidentCleared;
import com.asierortiz.bidean.incidents.IncidentOpened;
import com.asierortiz.bidean.incidents.IncidentUpdated;
import com.asierortiz.bidean.incidents.PublicationApplied;
import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.shared.TravelDirection;
import io.swagger.v3.oas.annotations.media.Schema;
import java.time.Instant;
import org.jspecify.annotations.Nullable;

/**
 * What the live stream sends. Each message is one server-sent event whose name is its {@code kind}
 * and whose data is the message as JSON. These records are the wire format, kept apart from the
 * module events they come from so that those can change without breaking open pages.
 */
@Schema(
        oneOf = {
            LiveMessage.IncidentOpenedMessage.class,
            LiveMessage.IncidentUpdatedMessage.class,
            LiveMessage.IncidentClearedMessage.class,
            LiveMessage.PublicationMessage.class
        })
sealed interface LiveMessage {

    String kind();

    /**
     * A new incident, or one announced ahead that has begun; on its own it is enough for a notice such
     * as "accident on the AP-68, km 30".
     *
     * @param junction on the slip roads of the junction at {@code kmFrom}, not on the road itself
     */
    record IncidentOpenedMessage(
            @Schema(allowableValues = "incident-opened") String kind,
            String id,
            IncidentType type,
            @Nullable String road,
            @Nullable Double kmFrom,
            @Nullable Double kmTo,
            @Nullable String direction,
            TravelDirection travelDirection,
            Instant validFrom,
            @Nullable String trafficImpact,
            boolean junction)
            implements LiveMessage {

        static IncidentOpenedMessage of(IncidentOpened event) {
            return new IncidentOpenedMessage(
                    "incident-opened",
                    event.incidentId(),
                    event.type(),
                    code(event.road()),
                    event.kmFrom(),
                    event.kmTo(),
                    event.direction(),
                    event.travelDirection(),
                    event.validFrom(),
                    event.trafficImpact(),
                    event.junction());
        }
    }

    record IncidentUpdatedMessage(
            @Schema(allowableValues = "incident-updated") String kind, String id) implements LiveMessage {

        static IncidentUpdatedMessage of(IncidentUpdated event) {
            return new IncidentUpdatedMessage("incident-updated", event.incidentId());
        }
    }

    /** @param minutes how long the incident lasted */
    record IncidentClearedMessage(
            @Schema(allowableValues = "incident-cleared") String kind,
            String id,
            IncidentType type,
            @Nullable String road,
            Instant clearedAt,
            long minutes)
            implements LiveMessage {

        static IncidentClearedMessage of(IncidentCleared event) {
            return new IncidentClearedMessage(
                    "incident-cleared",
                    event.incidentId(),
                    event.type(),
                    code(event.road()),
                    event.clearedAt(),
                    event.duration().toMinutes());
        }
    }

    /** Sent after every applied publication, even an unchanged one; pages reload what they show. */
    record PublicationMessage(
            @Schema(allowableValues = "publication") String kind,
            Instant publishedAt,
            int opened,
            int updated,
            int cleared,
            long active)
            implements LiveMessage {

        static PublicationMessage of(PublicationApplied event) {
            return new PublicationMessage(
                    "publication",
                    event.publishedAt(),
                    event.opened(),
                    event.updated(),
                    event.cleared(),
                    event.active());
        }
    }

    private static @Nullable String code(@Nullable RoadCode road) {
        return road == null ? null : road.value();
    }
}
