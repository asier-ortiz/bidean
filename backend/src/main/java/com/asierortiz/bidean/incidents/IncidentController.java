package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.courses.RoadCourses;
import com.asierortiz.bidean.history.KilometreIndex;
import com.asierortiz.bidean.shared.BoundingBox;
import com.asierortiz.bidean.shared.GeoJson.Feature;
import com.asierortiz.bidean.shared.GeoJson.FeatureCollection;
import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.shared.TravelDirection;
import com.asierortiz.bidean.towns.Province;
import com.asierortiz.bidean.towns.Town;
import com.asierortiz.bidean.towns.TownAreas;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Clock;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Stream;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.Point;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/{version}/incidents")
@Tag(name = "Incidents", description = "Incidents from the live DATEX II feed")
class IncidentController {

    private final IncidentRepository incidents;
    private final KilometreIndex kilometres;
    private final RoadCourses courses;
    private final IncidentDurations durations;
    private final IncidentsSeen seen;
    private final TravelDirections directions;
    private final TownAreas towns;
    private final Clock clock;

    IncidentController(
            IncidentRepository incidents,
            KilometreIndex kilometres,
            RoadCourses courses,
            IncidentDurations durations,
            IncidentsSeen seen,
            TravelDirections directions,
            TownAreas towns,
            Clock clock) {
        this.incidents = incidents;
        this.kilometres = kilometres;
        this.courses = courses;
        this.durations = durations;
        this.seen = seen;
        this.directions = directions;
        this.towns = towns;
        this.clock = clock;
    }

    @GetMapping(path = "/active", version = "v1")
    @Operation(
            summary = "Incidents active right now",
            description = "GeoJSON features, newest first. Incidents whose position is unknown have a null geometry "
                    + "but still carry their road and kilometres. The feed also announces planned works and events "
                    + "days ahead; those are left out unless includeUpcoming is set. Filters combine. With a town, "
                    + "the incidents that lie in it or run through it, and those the feed says are in it; with a "
                    + "province, those in any of its towns.")
    FeatureCollection<IncidentProperties> activeIncidents(
            @RequestParam(required = false)
                    @Parameter(
                            description = "Road code, any spelling: A-1, ap-68, N-I",
                            schema = @Schema(type = "string", example = "AP-68"))
                    @Nullable RoadCode road,
            @RequestParam(required = false)
                    @Parameter(
                            description = "Viewport: minLon,minLat,maxLon,maxLat (WGS 84)",
                            schema = @Schema(type = "string", example = "-2.75,42.80,-2.60,42.90"))
                    @Nullable BoundingBox bbox,
            @RequestParam(required = false)
                    @Parameter(description = "A town's slug, e.g. bilbao: the incidents within its limits")
                    @Nullable String town,
            @RequestParam(required = false)
                    @Parameter(description = "A province's slug, e.g. bizkaia: the incidents in its towns")
                    @Nullable String province,
            @RequestParam(defaultValue = "false")
                    @Parameter(description = "Also return planned works and events that have not started yet")
                    boolean includeUpcoming) {
        String within = town == null ? null : towns.find(town).map(Town::slug).orElseThrow(() -> townNotFound(town));
        Province in = province == null ? null : Province.find(province).orElseThrow(() -> provinceNotFound(province));
        Instant now = clock.instant();
        List<Incident> found;
        if (road != null) {
            found = incidents.findByStatusAndRoadOrderByKmFromAsc(IncidentStatus.ACTIVE, road);
            if (bbox != null) {
                found = found.stream()
                        .filter(incident -> within(incident, bbox))
                        .toList();
            }
        } else if (bbox != null) {
            found = incidents.findActiveWithin(bbox.minLon(), bbox.minLat(), bbox.maxLon(), bbox.maxLat());
        } else {
            found = incidents.findByStatus(IncidentStatus.ACTIVE);
        }
        return FeatureCollection.of(found.stream()
                .filter(incident -> includeUpcoming || !incident.validFrom().isAfter(now))
                .sorted(Comparator.comparing(Incident::validFrom).reversed())
                .map(incident -> feature(incident, now))
                .filter(feature ->
                        within == null || feature.properties().towns().contains(within))
                .filter(feature ->
                        in == null || feature.properties().provinces().contains(in))
                .toList());
    }

    @GetMapping(path = "/{id}", version = "v1")
    @Operation(summary = "One incident, active or cleared")
    Feature<IncidentProperties> incident(@PathVariable String id) {
        Instant now = clock.instant();
        return incidents.findById(id).map(incident -> feature(incident, now)).orElseThrow(() -> notFound(id));
    }

    @GetMapping(path = "/durations", version = "v1")
    @Operation(
            summary = "How long incidents usually stay published",
            description = "The median, in minutes, from the start the publisher gives to the publication the incident "
                    + "first went missing from, over the incidents cleared since live ingestion began. It is when "
                    + "the publisher withdrew them, not always when the road cleared: some go hours late, several "
                    + "at once, which is why no longer percentile is given. Each type carries its sample size: "
                    + "with few incidents the figure says little.")
    List<IncidentDurations.TypicalDuration> durations(
            @RequestParam(required = false)
                    @Parameter(
                            description = "Road code, any spelling: A-1, ap-68, N-I; every road when absent",
                            schema = @Schema(type = "string", example = "AP-68"))
                    @Nullable RoadCode road) {
        return durations.byType(road);
    }

    @GetMapping(path = "/seen", version = "v1")
    @Operation(
            summary = "What the live feed has published on a road",
            description = "Every incident seen on the road since the live feed has been watched, in force or "
                    + "cleared, by type: Bidean's own record, which holds the roads the Traffic Directorate's "
                    + "history leaves out. Those that have begun are also counted by kilometre and, roadworks "
                    + "apart, by weekday and hour, as the history's are.")
    IncidentsSeen.Seen seenOnRoad(
            @RequestParam
                    @Parameter(
                            description = "Road code, any spelling: A-1, ap-68, N-I",
                            schema = @Schema(type = "string", example = "AP-8"))
                    RoadCode road) {
        return seen.on(road, clock.instant());
    }

    private static boolean within(Incident incident, BoundingBox bbox) {
        return incident.geometry() != null
                && bbox.envelope().intersects(incident.geometry().getEnvelopeInternal());
    }

    /**
     * The incident with the best position known: as published; traced along the road when the feed only
     * gives the two ends of a stretch; or estimated from its kilometre when it gives no coordinates. A
     * stretch follows the road's course from OpenStreetMap when it can, else the kilometre points; a
     * point placed by its kilometre is put on the road's course. Where the road's course is known,
     * nothing placed by kilometre is drawn away from it: a kilometre point hundreds of metres off the
     * road is not where the incident is, and the incident is better left off the map.
     */
    private Feature<IncidentProperties> feature(Incident incident, Instant now) {
        Geometry geometry = incident.geometry();
        PositionSource position = geometry == null ? null : PositionSource.PUBLISHED;
        RoadCode road = incident.road();
        Double from = incident.kmFrom();
        Double to = incident.kmTo();
        if (road != null && from != null) {
            if (geometry instanceof LineString line && line.getNumPoints() == 2 && to != null) {
                var traced = courses.between(road, line.getStartPoint(), line.getEndPoint())
                        .or(() -> pieceByPiece(road, from, to));
                if (traced.isPresent()) {
                    geometry = traced.get();
                    position = PositionSource.TRACED;
                }
            } else if (geometry == null) {
                Optional<Geometry> estimated = to == null ? atKilometre(road, from) : alongKilometres(road, from, to);
                if (estimated.isPresent()) {
                    geometry = estimated.get();
                    position = PositionSource.ESTIMATED;
                }
            }
        }
        List<Town> in = towns(incident, geometry);
        return Feature.of(
                incident.id(),
                geometry,
                IncidentProperties.of(
                        incident,
                        now,
                        position,
                        directions.of(incident),
                        asItIsCalled(incident.direction()),
                        asItIsCalled(incident.municipality()),
                        in.stream().map(Town::slug).toList(),
                        provinces(incident, in)));
    }

    /**
     * A municipality under the name its own page gives it: the feed writes Donostia-San Sebastián for
     * what the municipal limits call Donostia/San Sebastián. A name no municipality goes by stays as
     * the feed wrote it.
     *
     * <p>So does the place an incident's direction names, when it is a municipality: the feed's
     * {@code IRÚN} read "Sentido Irún" on a card that placed the incident in Irun.
     */
    private @Nullable String asItIsCalled(@Nullable String municipality) {
        if (municipality == null) {
            return null;
        }
        return towns.named(municipality).map(Town::name).orElse(municipality);
    }

    /**
     * The towns an incident is in: those its position lies in or its stretch runs through, and the one
     * the feed names. The feed names one for a third of the incidents, and one only for works that
     * cross several; an incident it gives no position for is in the town it names, if any.
     *
     * <p>An incident left off the map, because its kilometre point lies away from what OpenStreetMap
     * maps of its road, is in the town that kilometre point is in: on 18 Dec 2026 a landslide at km 33
     * of the BI-3144, whose mapped course ends at km 32, belonged to no town, while the official post
     * of that kilometre stands in Gatika, the town the Traffic Directorate's own page gives it. A point
     * too far from a road to draw an incident on is near enough to tell the town.
     */
    private List<Town> towns(Incident incident, @Nullable Geometry geometry) {
        Set<Town> in = new LinkedHashSet<>();
        if (geometry != null) {
            in.addAll(towns.crossedBy(geometry));
        } else if (incident.road() != null && incident.kmFrom() != null) {
            Stream.of(incident.kmFrom(), incident.kmTo())
                    .filter(Objects::nonNull)
                    .flatMap(km -> kilometres.locate(incident.road(), km).stream())
                    .flatMap(point -> towns.crossedBy(point).stream())
                    .forEach(in::add);
        }
        String named = incident.municipality();
        if (named != null) {
            towns.named(named).ifPresent(in::add);
        }
        return List.copyOf(in);
    }

    /**
     * The provinces an incident is in: those of its towns, a stretch across a provincial limit being in
     * both. One in no town is in the province the feed gives it, when it gives one of the three.
     */
    private static List<Province> provinces(Incident incident, List<Town> in) {
        if (in.isEmpty()) {
            return Province.parse(incident.province()).map(List::of).orElse(List.of());
        }
        return in.stream().map(Town::province).distinct().sorted().toList();
    }

    /** A kilometre point: on the road's course when it is known and near it, nowhere when known and far. */
    private Optional<Geometry> atKilometre(RoadCode road, double km) {
        return kilometres.locate(road, km).flatMap(point -> {
            if (courses.course(road).isEmpty()) {
                return Optional.of(point);
            }
            return courses.onto(road, point).map(Geometry.class::cast);
        });
    }

    /** From one kilometre to another: along the road's course, else through the kilometre points, else at the first. */
    private Optional<Geometry> alongKilometres(RoadCode road, double from, double to) {
        Optional<Point> start = kilometres.locate(road, from);
        Optional<Point> end = kilometres.locate(road, to);
        if (start.isPresent() && end.isPresent()) {
            var along = courses.between(road, start.get(), end.get());
            if (along.isPresent()) {
                return along.map(Geometry.class::cast);
            }
        }
        return pieceByPiece(road, from, to).map(Geometry.class::cast).or(() -> atKilometre(road, from));
    }

    /** Below this share of its kilometre points on the road, a stretch is not where the road is. */
    static final double ON_THE_ROAD = 0.8;

    /**
     * A stretch through the kilometre points between two kilometres, each piece between two of them
     * along the road's course where both lie on it, straight where they do not: where OpenStreetMap
     * leaves a piece of the road without its code (two roads sharing a carriageway under one code, for
     * one). Empty when too few of the points lie on the road: the kilometre index is then elsewhere.
     */
    private Optional<LineString> pieceByPiece(RoadCode road, double from, double to) {
        Optional<LineString> trace = kilometres.trace(road, from, to);
        if (trace.isEmpty() || courses.course(road).isEmpty()) {
            return trace;
        }
        GeometryFactory factory = trace.get().getFactory();
        Coordinate[] points = trace.get().getCoordinates();
        List<Coordinate> path = new ArrayList<>(List.of(points[0]));
        int onTheRoad = courses.onto(road, factory.createPoint(points[0])).isPresent() ? 1 : 0;
        for (int i = 1; i < points.length; i++) {
            Point point = factory.createPoint(points[i]);
            if (courses.onto(road, point).isPresent()) {
                onTheRoad++;
            }
            Coordinate[] piece = courses.between(road, factory.createPoint(points[i - 1]), point)
                    .map(LineString::getCoordinates)
                    .orElse(new Coordinate[] {points[i - 1], points[i]});
            for (Coordinate coordinate : piece) {
                if (!path.getLast().equals2D(coordinate)) {
                    path.add(coordinate);
                }
            }
        }
        if (onTheRoad < ON_THE_ROAD * points.length || path.size() < 2) {
            return Optional.empty();
        }
        return Optional.of(factory.createLineString(path.toArray(Coordinate[]::new)));
    }

    /** Where an incident's geometry comes from. */
    enum PositionSource {
        /** As the feed gives it. */
        PUBLISHED,
        /** The feed's two ends, joined along the road through the kilometre index. */
        TRACED,
        /** The feed gives no coordinates; placed at its kilometres through the kilometre index. */
        ESTIMATED
    }

    private static ErrorResponseException provinceNotFound(String province) {
        ProblemDetail problem =
                ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "No province goes by " + province);
        problem.setTitle("Province not found");
        return new ErrorResponseException(HttpStatus.NOT_FOUND, problem, null);
    }

    private static ErrorResponseException townNotFound(String town) {
        ProblemDetail problem =
                ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "No municipality goes by " + town);
        problem.setTitle("Town not found");
        return new ErrorResponseException(HttpStatus.NOT_FOUND, problem, null);
    }

    private static ErrorResponseException notFound(String id) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "No incident with id " + id);
        problem.setTitle("Incident not found");
        return new ErrorResponseException(HttpStatus.NOT_FOUND, problem, null);
    }

    /**
     * @param detail the publisher's own sub-type, e.g. {@code brokenDownVehicle}
     * @param kmFrom kilometre point, or start of the stretch
     * @param kmTo end of the stretch, null for a single point
     * @param junction on the slip roads of the junction at {@code kmFrom}, not on the road itself
     * @param direction named direction of travel, e.g. {@code BILBAO}
     * @param travelDirection which way along the road that is, by kilometre points
     * @param municipality the one the feed names, under the name its page goes by when it has one
     * @param validUntil planned end, for works and events
     * @param upcoming planned to start later: works or an event announced in advance
     * @param clearedAt when the incident left the feed, for cleared ones
     * @param position where the geometry comes from; null when there is none
     * @param towns the slugs of the municipalities the incident is in: where it lies or runs through, and
     *     the one the feed names; empty when neither says
     * @param provinces the provinces of those municipalities; with none, the one the feed gives
     */
    record IncidentProperties(
            IncidentType type,
            String detail,
            @Nullable String road,
            @Nullable Double kmFrom,
            @Nullable Double kmTo,
            boolean junction,
            @Nullable String direction,
            TravelDirection travelDirection,
            @Nullable String municipality,
            @Nullable String province,
            @Nullable String trafficImpact,
            Instant validFrom,
            @Nullable Instant validUntil,
            boolean upcoming,
            IncidentStatus status,
            Instant firstSeenAt,
            Instant lastSeenAt,
            @Nullable Instant clearedAt,
            @Nullable PositionSource position,
            List<String> towns,
            List<Province> provinces) {

        static IncidentProperties of(
                Incident incident,
                Instant now,
                @Nullable PositionSource position,
                TravelDirection travelDirection,
                @Nullable String direction,
                @Nullable String municipality,
                List<String> towns,
                List<Province> provinces) {
            return new IncidentProperties(
                    incident.type(),
                    incident.detail(),
                    incident.road() == null ? null : incident.road().value(),
                    incident.kmFrom(),
                    incident.kmTo(),
                    incident.junction(),
                    direction,
                    travelDirection,
                    municipality,
                    incident.province(),
                    incident.trafficImpact(),
                    incident.validFrom(),
                    incident.validUntil(),
                    incident.validFrom().isAfter(now),
                    incident.status(),
                    incident.firstSeenAt(),
                    incident.lastSeenAt(),
                    incident.clearedAt(),
                    position,
                    towns,
                    provinces);
        }
    }
}
