package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.cameras.CameraPosition;
import com.asierortiz.bidean.cameras.CamerasByRoad;
import com.asierortiz.bidean.history.KilometreIndex;
import com.asierortiz.bidean.history.KilometreLocation;
import com.asierortiz.bidean.history.Towns;
import com.asierortiz.bidean.incidents.Destinations.Place;
import com.asierortiz.bidean.incidents.Destinations.Way;
import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.shared.TravelDirection;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.Map;
import java.util.NavigableMap;
import java.util.Optional;
import java.util.TreeMap;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.LineString;
import org.springframework.stereotype.Component;

/**
 * Turns the destination the feed names into a way along the road, by kilometre points. Roads are drawn
 * from the kilometre index and, where the history has none of a road, from its cameras; destinations
 * are placed through the municipalities of the history and a few other places. Both are rebuilt every
 * quarter of an hour, or every minute while no road is known yet, as during startup, before the
 * kilometre index has loaded.
 */
@Component
class TravelDirections {

    static final Duration REFRESH = Duration.ofMinutes(15);
    static final Duration REFRESH_WHILE_EMPTY = Duration.ofMinutes(1);

    private final KilometreIndex kilometres;
    private final CamerasByRoad cameras;
    private final Towns towns;
    private final Clock clock;
    private volatile @Nullable Known known;

    TravelDirections(KilometreIndex kilometres, CamerasByRoad cameras, Towns towns, Clock clock) {
        this.kilometres = kilometres;
        this.cameras = cameras;
        this.towns = towns;
        this.clock = clock;
    }

    TravelDirection of(Incident incident) {
        return of(incident.road(), incident.kmFrom(), incident.kmTo(), incident.direction(), incident.geometry());
    }

    /**
     * @param geometry the incident's own: a stretch published with both ends gives the road's direction
     *     when nothing else is known of the road
     */
    TravelDirection of(
            @Nullable RoadCode road,
            @Nullable Double kmFrom,
            @Nullable Double kmTo,
            @Nullable String named,
            @Nullable Geometry geometry) {
        Known known = current();
        var destination = known.destinations().read(named);
        if (destination.isEmpty()) {
            return TravelDirection.UNKNOWN;
        }
        if (destination.get() instanceof Way way) {
            return way.direction();
        }
        Place place = (Place) destination.get();
        if (road == null || kmFrom == null) {
            return TravelDirection.UNKNOWN;
        }
        double to = kmTo == null ? kmFrom : kmTo;
        return Optional.ofNullable(known.lines().get(road))
                .or(() -> ownLine(kmFrom, kmTo, geometry))
                .map(line -> line.towards(place.at(), kmFrom, to))
                .orElse(TravelDirection.UNKNOWN);
    }

    /** A stretch's own two ends, as the feed gives them: from its first kilometre to its last. */
    private static Optional<RoadLine> ownLine(double kmFrom, @Nullable Double kmTo, @Nullable Geometry geometry) {
        if (kmTo == null || kmTo.equals(kmFrom) || !(geometry instanceof LineString line) || line.getNumPoints() < 2) {
            return Optional.empty();
        }
        NavigableMap<Double, Coordinate> ends = new TreeMap<>();
        ends.put(kmFrom, line.getCoordinateN(0));
        ends.put(kmTo, line.getCoordinateN(line.getNumPoints() - 1));
        return RoadLine.of(ends);
    }

    /** Drops the roads and places known, so that the next question reads them again: for tests that change them. */
    void forget() {
        known = null;
    }

    private Known current() {
        Known current = known;
        Instant now = clock.instant();
        if (current == null
                || current.builtAt()
                        .plus(current.lines().isEmpty() ? REFRESH_WHILE_EMPTY : REFRESH)
                        .isBefore(now)) {
            current = build(now);
            known = current;
        }
        return current;
    }

    private Known build(Instant now) {
        Map<RoadCode, NavigableMap<Double, Coordinate>> points = new HashMap<>();
        for (KilometreLocation point : kilometres.points()) {
            points.computeIfAbsent(point.road(), road -> new TreeMap<>())
                    .put((double) point.km(), new Coordinate(point.longitude(), point.latitude()));
        }
        Map<RoadCode, NavigableMap<Double, Coordinate>> byCameras = new HashMap<>();
        for (CameraPosition camera : cameras.positions()) {
            if (!points.containsKey(camera.road())) {
                byCameras
                        .computeIfAbsent(camera.road(), road -> new TreeMap<>())
                        .putIfAbsent(camera.km(), new Coordinate(camera.longitude(), camera.latitude()));
            }
        }
        points.putAll(byCameras);

        Map<RoadCode, RoadLine> lines = new HashMap<>();
        points.forEach((road, line) -> RoadLine.of(line).ifPresent(built -> lines.put(road, built)));
        return new Known(Map.copyOf(lines), Destinations.of(towns.locations()), now);
    }

    private record Known(Map<RoadCode, RoadLine> lines, Destinations destinations, Instant builtAt) {}
}
