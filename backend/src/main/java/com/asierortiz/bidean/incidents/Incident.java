package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.feeds.DatexSituation;
import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.KilometrePoint;
import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.shared.TravelDirection;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.Duration;
import java.time.Instant;
import java.util.Objects;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Geometry;

/**
 * An incident seen in the live feed. It stays ACTIVE while the feed keeps publishing it and becomes
 * CLEARED once it has been missing long enough; cleared incidents are kept, as they are the only
 * source of measured durations.
 */
@Entity
@Table(name = "incident")
class Incident {

    @Id
    private String id;

    @Enumerated(EnumType.STRING)
    private IncidentType type;

    private String detail;
    private @Nullable RoadCode road;
    private @Nullable Double kmFrom;
    private @Nullable Double kmTo;
    private boolean junction;
    private @Nullable String direction;
    private @Nullable String municipality;
    private @Nullable String province;
    private @Nullable String trafficImpact;
    private @Nullable Geometry geometry;
    private int version;
    private Instant createdAt;
    private Instant validFrom;
    private @Nullable Instant validUntil;

    @Enumerated(EnumType.STRING)
    private IncidentStatus status;

    private Instant firstSeenAt;
    private Instant lastSeenAt;
    private @Nullable Instant missingSince;
    private int missedSnapshots;
    private @Nullable Instant clearedAt;

    /** For JPA. */
    protected Incident() {
        this.id = "";
        this.type = IncidentType.OTHER;
        this.detail = "";
        this.createdAt = Instant.EPOCH;
        this.validFrom = Instant.EPOCH;
        this.status = IncidentStatus.ACTIVE;
        this.firstSeenAt = Instant.EPOCH;
        this.lastSeenAt = Instant.EPOCH;
    }

    static Incident open(DatexSituation situation, Instant seenAt) {
        Incident incident = new Incident();
        incident.id = situation.id();
        incident.copyFrom(situation);
        incident.firstSeenAt = seenAt;
        incident.lastSeenAt = seenAt;
        return incident;
    }

    /**
     * The situation is in the latest publication again.
     *
     * @return true when the publisher edited it since it was last seen
     */
    boolean seenAgain(DatexSituation situation, Instant seenAt) {
        lastSeenAt = seenAt;
        missingSince = null;
        missedSnapshots = 0;
        if (situation.version() == version) {
            if (readDifferently(situation)) {
                copyFrom(situation);
            }
            return false;
        }
        copyFrom(situation);
        return true;
    }

    /** A cleared situation came back: the clearance was premature or the publisher reopened it. */
    void reopen(DatexSituation situation, Instant seenAt) {
        copyFrom(situation);
        status = IncidentStatus.ACTIVE;
        clearedAt = null;
        missingSince = null;
        missedSnapshots = 0;
        lastSeenAt = seenAt;
    }

    /**
     * The situation is missing from a publication.
     *
     * @return true when this absence clears the incident
     */
    boolean missingFrom(Instant publishedAt, int absencesToClear) {
        if (missingSince == null) {
            missingSince = publishedAt;
        }
        missedSnapshots++;
        if (missedSnapshots < absencesToClear) {
            return false;
        }
        status = IncidentStatus.CLEARED;
        clearedAt = missingSince;
        return true;
    }

    /**
     * The same version of the situation, read otherwise than when it was stored: a later Bidean reads
     * the feed better, as when it learnt the names the feed gives a junction's slip roads, and what it
     * stored before must not wait for the publisher to edit the situation.
     */
    private boolean readDifferently(DatexSituation situation) {
        return type != situation.type()
                || !detail.equals(situation.detail())
                || !Objects.equals(road, situation.road())
                || !Objects.equals(kmFrom, km(situation.from()))
                || !Objects.equals(kmTo, km(situation.to()))
                || junction != situation.junction()
                || !Objects.equals(municipality, situation.municipality());
    }

    private void copyFrom(DatexSituation situation) {
        type = situation.type();
        detail = situation.detail();
        road = situation.road();
        kmFrom = km(situation.from());
        kmTo = km(situation.to());
        junction = situation.junction();
        direction = situation.direction();
        municipality = situation.municipality();
        province = situation.province();
        trafficImpact = situation.trafficImpact();
        geometry = situation.geometry();
        version = situation.version();
        createdAt = situation.createdAt();
        validFrom = situation.validFrom();
        validUntil = situation.validUntil();
    }

    private static @Nullable Double km(@Nullable KilometrePoint point) {
        return point == null ? null : point.km();
    }

    /**
     * @param towards the destination the feed names, as the pages call it
     * @param town the municipality it is in, as the pages call it
     */
    IncidentOpened openedEvent(TravelDirection travelDirection, @Nullable String towards, @Nullable String town) {
        return new IncidentOpened(
                id,
                type,
                road,
                kmFrom,
                kmTo,
                direction,
                travelDirection,
                validFrom,
                trafficImpact,
                junction,
                towards,
                town);
    }

    IncidentCleared clearedEvent() {
        Instant end = clearedAt != null ? clearedAt : lastSeenAt;
        return new IncidentCleared(id, type, road, end, Duration.between(validFrom, end));
    }

    String id() {
        return id;
    }

    IncidentType type() {
        return type;
    }

    String detail() {
        return detail;
    }

    @Nullable RoadCode road() {
        return road;
    }

    @Nullable Double kmFrom() {
        return kmFrom;
    }

    @Nullable Double kmTo() {
        return kmTo;
    }

    /** On the slip roads of the junction at {@link #kmFrom()}, not on the road itself. */
    boolean junction() {
        return junction;
    }

    @Nullable String direction() {
        return direction;
    }

    @Nullable String municipality() {
        return municipality;
    }

    @Nullable String province() {
        return province;
    }

    @Nullable String trafficImpact() {
        return trafficImpact;
    }

    @Nullable Geometry geometry() {
        return geometry;
    }

    int version() {
        return version;
    }

    Instant validFrom() {
        return validFrom;
    }

    @Nullable Instant validUntil() {
        return validUntil;
    }

    IncidentStatus status() {
        return status;
    }

    Instant firstSeenAt() {
        return firstSeenAt;
    }

    Instant lastSeenAt() {
        return lastSeenAt;
    }

    @Nullable Instant missingSince() {
        return missingSince;
    }

    @Nullable Instant clearedAt() {
        return clearedAt;
    }
}
