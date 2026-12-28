package com.asierortiz.bidean.trips;

import com.asierortiz.bidean.feeds.FeedRoute;
import com.asierortiz.bidean.feeds.FeedUnavailableException;
import com.asierortiz.bidean.feeds.RouteFeed;
import com.asierortiz.bidean.history.KilometreIndex;
import com.asierortiz.bidean.roads.KnownRoads;
import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.trips.Trip.TripRoute;
import com.asierortiz.bidean.trips.TripLimits.EngineBusyException;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import java.time.Duration;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.PrecisionModel;
import org.springframework.stereotype.Service;

/**
 * Works out the drive between two places: asks the routing engine for it and tells it by the roads
 * Bidean knows. A drive worked out is kept for a day, so that the same two places asked for again,
 * by anybody, do not reach the engine.
 *
 * <p>{@code bidean.trips} counts the drives asked for by how each went: {@code served} by the
 * engine, {@code cached}, {@code refused} to an address over its limit, or {@code unavailable}, the
 * engine being busy or not answering. {@code bidean.trips.engine} is how long the engine takes. A
 * drive refused is counted in {@code bidean.requests.refused} too, with what every other limit on
 * an address turns away.
 */
@Service
class Trips {

    /** A drive between two places changes when the map does, once a month. */
    static final Duration KEPT_FOR = Duration.ofHours(24);

    /** Room for the pairs of places anybody asks for in a day, at a kilobyte or so each. */
    static final int KEPT_AT_MOST = 20_000;

    /** The engine's first choice and one other way. */
    static final int WAYS = 2;

    /** A road gets a page, or a kilometre point, now and then: what follows from them is looked at again. */
    static final Duration RENAMED_KEPT_FOR = Duration.ofHours(1);

    private static final GeometryFactory WGS84 = new GeometryFactory(new PrecisionModel(), 4326);

    private final RouteFeed engine;
    private final KnownRoads roads;
    private final KilometreIndex kilometres;
    private final TripLimits limits;
    private final Cache<Asked, Trip> kept = Caffeine.newBuilder()
            .expireAfterWrite(KEPT_FOR)
            .maximumSize(KEPT_AT_MOST)
            .build();
    private final Cache<Boolean, Map<RoadCode, RoadCode>> renamed =
            Caffeine.newBuilder().expireAfterWrite(RENAMED_KEPT_FOR).build();
    private final Counter served;
    private final Counter cached;
    private final Counter refused;
    private final Counter unavailable;
    private final Counter turnedAway;
    private final Timer engineTime;

    Trips(RouteFeed engine, KnownRoads roads, KilometreIndex kilometres, TripLimits limits, MeterRegistry registry) {
        this.engine = engine;
        this.roads = roads;
        this.kilometres = kilometres;
        this.limits = limits;
        this.served = outcome(registry, "served");
        this.cached = outcome(registry, "cached");
        this.refused = outcome(registry, "refused");
        this.unavailable = outcome(registry, "unavailable");
        // The same meter as the API's limit on requests, for one panel to show every limit at work.
        this.turnedAway = Counter.builder("bidean.requests.refused")
                .description("Requests turned away by a limit on what one address may ask")
                .tag("limit", "trips")
                .register(registry);
        this.engineTime = Timer.builder("bidean.trips.engine")
                .description("How long the routing engine takes to work out a drive")
                .publishPercentileHistogram()
                .minimumExpectedValue(Duration.ofMillis(1))
                .maximumExpectedValue(Duration.ofSeconds(2))
                .register(registry);
    }

    private static Counter outcome(MeterRegistry registry, String outcome) {
        return Counter.builder("bidean.trips")
                .description("Drives asked for, by how each went")
                .tag("outcome", outcome)
                .register(registry);
    }

    /**
     * @throws EngineBusyException when the engine has as many questions in hand as it is asked at once
     * @throws FeedUnavailableException when the engine cannot be asked, or does not answer in time
     */
    Trip between(Place from, Place to, boolean avoidTolls) {
        Asked asked = new Asked(from.slug(), to.slug(), avoidTolls);
        Trip known = kept.getIfPresent(asked);
        if (known != null) {
            cached.increment();
            return known;
        }
        List<FeedRoute> found;
        try {
            found = limits.inTurn(() -> {
                // Its own time, without the wait for a turn.
                Timer.Sample sample = Timer.start();
                try {
                    return engine.routes(point(from), point(to), avoidTolls);
                } finally {
                    sample.stop(engineTime);
                }
            });
        } catch (EngineBusyException | FeedUnavailableException e) {
            unavailable.increment();
            throw e;
        }
        Trip trip = tell(from, to, found);
        kept.put(asked, trip);
        served.increment();
        return trip;
    }

    /** A drive turned away because its address has asked for too many. */
    void countRefused() {
        refused.increment();
        turnedAway.increment();
    }

    /** Drops every drive kept: a map just changed, or a test that starts from nothing. */
    void forget() {
        kept.invalidateAll();
        renamed.invalidateAll();
    }

    private Trip tell(Place from, Place to, List<FeedRoute> found) {
        Set<RoadCode> known = roads.codes();
        Map<RoadCode, RoadCode> otherwiseNamed =
                renamed.get(Boolean.TRUE, once -> RenamedRoads.of(known, kilometres.points()));
        List<TripRoute> routes = new ArrayList<>();
        for (FeedRoute route : found) {
            TripRoute told = TripPlanner.plan(route, known, kilometres, otherwiseNamed);
            // Another way is worth telling when it goes along other roads: the same roads through
            // other streets of a town are the same drive here.
            boolean another = routes.stream()
                    .noneMatch(earlier -> TripPlanner.roads(earlier).equals(TripPlanner.roads(told)));
            if (another && routes.size() < WAYS) {
                routes.add(told);
            }
        }
        LocalDate mapDate = found.isEmpty() ? null : found.getFirst().mapDate();
        return new Trip(from, to, List.copyOf(routes), mapDate);
    }

    private static Point point(Place place) {
        return WGS84.createPoint(new Coordinate(place.longitude(), place.latitude()));
    }

    private record Asked(String from, String to, boolean avoidTolls) {}
}
