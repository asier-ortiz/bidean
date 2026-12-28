package com.asierortiz.bidean.feeds.router;

import com.asierortiz.bidean.feeds.FeedRoute;
import com.asierortiz.bidean.feeds.FeedUnavailableException;
import com.asierortiz.bidean.feeds.RouteFeed;
import com.asierortiz.bidean.feeds.router.RouterClient.Intersection;
import com.asierortiz.bidean.feeds.router.RouterClient.Route;
import com.asierortiz.bidean.feeds.router.RouterClient.RouteResult;
import com.asierortiz.bidean.feeds.router.RouterClient.Step;
import com.asierortiz.bidean.shared.RoadCode;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.PrecisionModel;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClientException;

/**
 * Asks the routing engine for a drive and reads its answer into Bidean's terms: each stretch with
 * the roads whose code it carries, as {@link RoadCode} reads them (OpenStreetMap's {@code N-I} is
 * the N-1), where it starts and ends, and whether it is on a toll road.
 */
@Component
class OsrmRouteFeed implements RouteFeed {

    /**
     * How many other ways of making the drive to look for, besides the engine's first choice: as many
     * as the image lets a request ask for. Asked for one, it finds none where it finds one asked for
     * two (Bilbao to Donostia/San Sebastián, on the map of 26 Dec 2026).
     */
    static final int ALTERNATIVES = 2;

    /** What the engine answers when no road joins the two places, or one of them is by no road. */
    private static final Set<String> NO_WAY = Set.of("NoRoute", "NoSegment");

    private static final GeometryFactory WGS84 = new GeometryFactory(new PrecisionModel(), 4326);

    private final RouterClient client;

    OsrmRouteFeed(RouterClient client) {
        this.client = client;
    }

    @Override
    public List<FeedRoute> routes(Point from, Point to, boolean avoidTolls) {
        RouteResult result;
        try {
            result = client.route(places(from, to), true, "false", ALTERNATIVES, avoidTolls ? "toll" : null);
        } catch (HttpClientErrorException.BadRequest e) {
            // The engine answers 400 to what it cannot do, and its body says what: that there is no
            // way between two places is an answer, not a failure.
            if (NO_WAY.stream().anyMatch(code -> e.getResponseBodyAsString().contains("\"" + code + "\""))) {
                return List.of();
            }
            throw new FeedUnavailableException("The routing engine refused the request", e);
        } catch (RestClientException e) {
            throw new FeedUnavailableException("The routing engine is unavailable", e);
        }
        List<Route> routes = result.routes();
        if (!"Ok".equals(result.code()) || routes == null) {
            throw new FeedUnavailableException("The routing engine answered " + result.code(), null);
        }
        LocalDate mapDate = mapDate(result.dataVersion());
        return routes.stream().map(route -> read(route, mapDate)).toList();
    }

    /** To a metre or so, which is as near as a place is known. */
    static String places(Point from, Point to) {
        return String.format(Locale.ROOT, "%.5f,%.5f;%.5f,%.5f", from.getX(), from.getY(), to.getX(), to.getY());
    }

    private static FeedRoute read(Route route, @Nullable LocalDate mapDate) {
        List<Step> driven =
                route.legs().stream().flatMap(leg -> leg.steps().stream()).toList();
        List<FeedRoute.Step> steps = new ArrayList<>();
        for (int i = 0; i < driven.size(); i++) {
            Step step = driven.get(i);
            // The last step is the arrival, a point with no length.
            if (step.distance() <= 0) {
                continue;
            }
            // A step ends where the next one starts.
            Point start = point(step.maneuver().location());
            Point end =
                    i + 1 < driven.size() ? point(driven.get(i + 1).maneuver().location()) : start;
            steps.add(new FeedRoute.Step(
                    roads(step.ref()), step.distance(), start, end, toll(step), path(step.geometry(), start, end)));
        }
        return new FeedRoute(route.distance(), route.duration(), List.copyOf(steps), mapDate);
    }

    /** The roads a way's {@code ref} names: one, or several joined by semicolons; none that is no road code. */
    static List<RoadCode> roads(@Nullable String ref) {
        if (ref == null) {
            return List.of();
        }
        return Arrays.stream(ref.split(";"))
                .map(RoadCode::parse)
                .flatMap(Optional::stream)
                .distinct()
                .toList();
    }

    /** The line a step is driven along; straight from its start to its end when the engine gives none. */
    private static LineString path(@Nullable String geometry, Point start, Point end) {
        List<Coordinate> line = geometry == null ? List.of() : decode(geometry);
        return line.size() >= 2
                ? WGS84.createLineString(line.toArray(Coordinate[]::new))
                : WGS84.createLineString(new Coordinate[] {start.getCoordinate(), end.getCoordinate()});
    }

    /**
     * A line as the engine writes it: Google's encoded polyline, each point as how far it lies from
     * the one before, in hundred-thousandths of a degree, latitude first.
     */
    static List<Coordinate> decode(String polyline) {
        List<Coordinate> line = new ArrayList<>();
        int at = 0;
        int latitude = 0;
        int longitude = 0;
        while (at < polyline.length()) {
            int[] moved = new int[2];
            for (int i = 0; i < 2; i++) {
                int shift = 0;
                int value = 0;
                int chunk;
                do {
                    chunk = polyline.charAt(at++) - 63;
                    value |= (chunk & 0x1f) << shift;
                    shift += 5;
                } while (chunk >= 0x20 && at < polyline.length());
                moved[i] = (value & 1) != 0 ? ~(value >> 1) : value >> 1;
            }
            latitude += moved[0];
            longitude += moved[1];
            line.add(new Coordinate(longitude / 1e5, latitude / 1e5));
        }
        return line;
    }

    private static boolean toll(Step step) {
        List<Intersection> intersections = step.intersections();
        return intersections != null
                && intersections.stream()
                        .anyMatch(intersection -> intersection.classes() != null
                                && intersection.classes().contains("toll"));
    }

    private static Point point(List<Double> location) {
        return WGS84.createPoint(new Coordinate(location.get(0), location.get(1)));
    }

    /** The day of the map, which the image carries as the moment Geofabrik stamped it with. */
    static @Nullable LocalDate mapDate(@Nullable String dataVersion) {
        if (dataVersion == null) {
            return null;
        }
        try {
            return Instant.parse(dataVersion).atZone(ZoneOffset.UTC).toLocalDate();
        } catch (DateTimeParseException e) {
            return null;
        }
    }
}
