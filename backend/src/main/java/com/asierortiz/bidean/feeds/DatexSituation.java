package com.asierortiz.bidean.feeds;

import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.KilometrePoint;
import com.asierortiz.bidean.shared.RoadCode;
import java.time.Instant;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Geometry;

/**
 * A situation of the DATEX II feed, normalised.
 *
 * @param id stable identifier across publications ({@code GUID_823563})
 * @param version increases every time the publisher edits the situation
 * @param createdAt when the situation was first recorded
 * @param validFrom when it started
 * @param validUntil planned end; only works and events have one
 * @param type Bidean's classification
 * @param detail the publisher's own sub-type ({@code brokenDownVehicle}, {@code roadworks}, ...)
 * @param from start kilometre; for a single point, its only kilometre
 * @param to end kilometre of a stretch, null for a single point
 * @param direction named direction of travel ({@code BILBAO}), when given
 * @param trafficImpact DATEX impact on traffic ({@code freeFlow}, {@code congested}, ...)
 * @param geometry point or line in WGS 84 (SRID 4326); null when the feed only gives ALERT-C codes
 */
public record DatexSituation(
        String id,
        int version,
        Instant createdAt,
        Instant validFrom,
        @Nullable Instant validUntil,
        IncidentType type,
        String detail,
        @Nullable RoadCode road,
        @Nullable KilometrePoint from,
        @Nullable KilometrePoint to,
        @Nullable String direction,
        @Nullable String municipality,
        @Nullable String province,
        @Nullable String trafficImpact,
        @Nullable Geometry geometry) {}
