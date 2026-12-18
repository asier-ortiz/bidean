package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.feeds.DatexSituation;
import com.asierortiz.bidean.feeds.DatexSnapshot;
import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.KilometrePoint;
import com.asierortiz.bidean.shared.RoadCode;
import java.time.Instant;
import java.util.List;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.PrecisionModel;

/** Builders for feed data in incident tests. */
final class Situations {

    static final Instant STARTED = Instant.parse("2026-12-12T22:46:31Z");

    private static final GeometryFactory GEOMETRIES = new GeometryFactory(new PrecisionModel(), 4326);

    private Situations() {}

    static DatexSnapshot snapshot(Instant publishedAt, DatexSituation... situations) {
        return new DatexSnapshot(publishedAt, List.of(situations));
    }

    /** An accident on the AP-68 at km 30, near Zuia (Álava). */
    static DatexSituation accident(String id) {
        return accident(id, 1);
    }

    static DatexSituation accident(String id, int version) {
        return accident(id, version, STARTED);
    }

    /** An accident that began at a given moment. */
    static DatexSituation accident(String id, int version, Instant started) {
        return new DatexSituation(
                id,
                version,
                started,
                started,
                null,
                IncidentType.ACCIDENT,
                "accident",
                RoadCode.valueOf("AP-68"),
                new KilometrePoint(30),
                null,
                "BILBAO",
                "Zuia",
                "ARABA",
                "freeFlow",
                GEOMETRIES.createPoint(new Coordinate(-2.8997, 43.0085)),
                false);
    }

    /** A cycling race announced for next week on the BI-3513, as the feed publishes them days ahead. */
    static DatexSituation eventNextWeek(String id) {
        return eventStarting(id, Instant.now().plus(java.time.Duration.ofDays(7)));
    }

    /** The same race, which closes the road, starting at a given moment. */
    static DatexSituation eventStarting(String id, Instant start) {
        return new DatexSituation(
                id,
                1,
                STARTED,
                start,
                start.plus(java.time.Duration.ofHours(3)),
                IncidentType.EVENT,
                "cyclingRace",
                RoadCode.valueOf("BI-3513"),
                new KilometrePoint(27),
                null,
                "CASTILLO ELEJABEITIA",
                null,
                "BIZKAIA",
                "impossible",
                GEOMETRIES.createPoint(new Coordinate(-2.87, 43.14)),
                false);
    }

    /** Works on the GI-20 from km 10 to km 12, published as a stretch from its first kilometre to its last. */
    static DatexSituation worksAlongTheGi20(String id) {
        return new DatexSituation(
                id,
                1,
                STARTED,
                STARTED,
                Instant.parse("2027-01-15T00:00:00Z"),
                IncidentType.ROADWORKS,
                "roadworks",
                RoadCode.valueOf("GI-20"),
                new KilometrePoint(10),
                new KilometrePoint(12),
                "DONOSTIA",
                "Donostia-San Sebastián",
                "GIPUZKOA",
                null,
                GEOMETRIES.createLineString(
                        new Coordinate[] {new Coordinate(-1.98, 43.29), new Coordinate(-1.96, 43.30)}),
                false);
    }

    /** Works on a slip road of the GI-20's junction at km 10, which the feed files as GI-20-10-3-1. */
    static DatexSituation worksOnAJunction(String id) {
        return worksOnAJunction(id, RoadCode.valueOf("GI-20"), new KilometrePoint(10), null, true, null);
    }

    /** The same works as Bidean read them before it knew a junction's name: on no road, metres along nothing. */
    static DatexSituation worksOnAJunctionReadAsNoRoad(String id) {
        return worksOnAJunction(id, null, new KilometrePoint(0), new KilometrePoint(0.18), false, null);
    }

    /** A slip road of that junction closed by works. */
    static DatexSituation closedSlipRoad(String id) {
        return worksOnAJunction(id, RoadCode.valueOf("GI-20"), new KilometrePoint(10), null, true, "impossible");
    }

    private static DatexSituation worksOnAJunction(
            String id,
            @Nullable RoadCode road,
            KilometrePoint from,
            @Nullable KilometrePoint to,
            boolean junction,
            @Nullable String trafficImpact) {
        return new DatexSituation(
                id,
                1,
                STARTED,
                STARTED,
                Instant.parse("2027-02-23T23:00:00Z"),
                IncidentType.ROADWORKS,
                "roadworks",
                road,
                from,
                to,
                "AÑORGA",
                null,
                "Desconocida",
                trafficImpact,
                null,
                junction);
    }

    /** Works on the A-1 near Vitoria-Gasteiz, km 350 to 352, with no coordinates. */
    static DatexSituation roadworksWithoutPosition(String id) {
        return new DatexSituation(
                id,
                1,
                STARTED,
                STARTED,
                Instant.parse("2027-01-15T00:00:00Z"),
                IncidentType.ROADWORKS,
                "roadworks",
                RoadCode.valueOf("A-1"),
                new KilometrePoint(350),
                new KilometrePoint(352),
                "MADRID",
                null,
                "ARABA",
                null,
                null,
                false);
    }
}
