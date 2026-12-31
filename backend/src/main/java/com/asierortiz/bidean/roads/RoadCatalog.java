package com.asierortiz.bidean.roads;

import com.asierortiz.bidean.cameras.CamerasByRoad;
import com.asierortiz.bidean.cameras.RoadCameras;
import com.asierortiz.bidean.courses.RoadCourses;
import com.asierortiz.bidean.history.HistoryByRoad;
import com.asierortiz.bidean.history.KilometreIndex;
import com.asierortiz.bidean.history.KilometreLocation;
import com.asierortiz.bidean.history.RoadHistorySummary;
import com.asierortiz.bidean.incidents.IncidentsByRoad;
import com.asierortiz.bidean.incidents.RoadIncidents;
import com.asierortiz.bidean.roads.RoadDetail.TraceSource;
import com.asierortiz.bidean.shared.BoundingBox;
import com.asierortiz.bidean.shared.GeoJson.MultiLineStringGeometry;
import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.towns.Province;
import com.asierortiz.bidean.towns.Town;
import com.asierortiz.bidean.towns.TownAreas;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeSet;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Envelope;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.MultiLineString;
import org.locationtech.jts.geom.PrecisionModel;
import org.locationtech.jts.simplify.DouglasPeuckerSimplifier;
import org.springframework.stereotype.Service;

/** Every road with an incident, live or past, or a camera, merged from what each module knows about it. */
@Service
class RoadCatalog implements KnownRoads {

    private final IncidentsByRoad incidents;
    private final CamerasByRoad cameras;
    private final HistoryByRoad history;
    private final KilometreIndex kilometres;
    private final RoadCourses courses;
    private final TownRoads townRoads;
    private final TownAreas towns;

    private static final GeometryFactory WGS84 = new GeometryFactory(new PrecisionModel(), 4326);

    /** Around a road's extent, in degrees (about 500 m): a road with a single known point is still a rectangle. */
    static final double MARGIN = 0.005;

    /** How far a road drawn among others may stray from where it runs, in degrees: about ten metres. */
    static final double TRACE_TOLERANCE_DEGREES = 0.0001;

    /** Shorter than this, in kilometres, two kilometre points are one place and not a stretch. */
    static final double SHORTEST_STRETCH_KM = 0.1;

    /** Fewer incidents than this on a road say nothing of whether the history records it. */
    static final int ENOUGH_TO_TELL = 5;

    /** A road that goes on this many kilometres past the last town its history names ends somewhere else. */
    static final double BEYOND_ITS_TOWNS_KM = 8;

    RoadCatalog(
            IncidentsByRoad incidents,
            CamerasByRoad cameras,
            HistoryByRoad history,
            KilometreIndex kilometres,
            RoadCourses courses,
            TownRoads townRoads,
            TownAreas towns) {
        this.incidents = incidents;
        this.cameras = cameras;
        this.history = history;
        this.kilometres = kilometres;
        this.courses = courses;
        this.townRoads = townRoads;
        this.towns = towns;
    }

    /** The roads that run through a town, in the catalogue's order; empty for a slug that is not a town's. */
    Optional<List<Road>> through(String town) {
        List<Road> all = all();
        return townRoads
                .through(
                        town,
                        all.stream().map(road -> new RoadCode(road.code())).toList())
                .map(codes -> {
                    Set<String> within = codes.stream().map(RoadCode::value).collect(Collectors.toSet());
                    return all.stream()
                            .filter(road -> within.contains(road.code()))
                            .toList();
                });
    }

    /** The roads that run through a province, in the catalogue's order; empty while its ground is not known. */
    Optional<List<Road>> through(Province province) {
        List<Road> all = all();
        return townRoads
                .through(
                        province,
                        all.stream().map(road -> new RoadCode(road.code())).toList())
                .map(codes -> {
                    Set<String> within = codes.stream().map(RoadCode::value).collect(Collectors.toSet());
                    return all.stream()
                            .filter(road -> within.contains(road.code()))
                            .toList();
                });
    }

    /** The same roads as {@link #all()}, by their codes alone. */
    @Override
    public Set<RoadCode> codes() {
        Stream<RoadCode> known = Stream.of(
                        incidents.summarize().stream().map(RoadIncidents::road),
                        cameras.summarize().stream().map(RoadCameras::road),
                        history.summarize().stream().map(RoadHistorySummary::road))
                .flatMap(Function.identity());
        return known.collect(Collectors.toUnmodifiableSet());
    }

    /** In natural order: A-1, A-8, A-15, AP-1… */
    List<Road> all() {
        Map<RoadCode, RoadIncidents> incidentsByRoad =
                incidents.summarize().stream().collect(Collectors.toMap(RoadIncidents::road, Function.identity()));
        Map<RoadCode, RoadCameras> camerasByRoad =
                cameras.summarize().stream().collect(Collectors.toMap(RoadCameras::road, Function.identity()));

        Map<RoadCode, RoadHistorySummary> historyByRoad =
                history.summarize().stream().collect(Collectors.toMap(RoadHistorySummary::road, Function.identity()));

        // Each road's lowest kilometre point: which end of its course comes first. And its highest.
        Map<RoadCode, KilometreLocation> firstKilometres = kilometres.points().stream()
                .collect(Collectors.toMap(KilometreLocation::road, Function.identity(), (first, later) -> first));
        Map<RoadCode, KilometreLocation> lastKilometres = kilometres.points().stream()
                .collect(Collectors.toMap(
                        KilometreLocation::road,
                        Function.identity(),
                        (first, later) -> later.km() > first.km() ? later : first));

        // What the history holds of the days the live feed has been watched, to tell the roads it leaves out.
        Map<RoadCode, Long> historySince =
                incidents.watchingSince().map(history::startedSince).orElse(Map.of());

        TreeSet<RoadCode> codes = new TreeSet<>(incidentsByRoad.keySet());
        codes.addAll(camerasByRoad.keySet());
        codes.addAll(historyByRoad.keySet());
        return codes.stream()
                .map(code -> merge(
                        code,
                        incidentsByRoad.get(code),
                        camerasByRoad.get(code),
                        historyByRoad.get(code),
                        historySince.getOrDefault(code, 0L),
                        firstKilometres.get(code),
                        lastKilometres.get(code)))
                .toList();
    }

    Optional<Road> find(RoadCode code) {
        return all().stream().filter(road -> road.code().equals(code.value())).findFirst();
    }

    /**
     * A road with where it is: around its course, kilometre points and cameras, so a road with nothing on
     * it now can be framed; and drawn along its course, or else through its kilometre points.
     */
    Optional<RoadDetail> detail(RoadCode code) {
        return find(code).map(road -> {
            var course = courses.course(code);
            if (course.isPresent()) {
                return RoadDetail.of(
                        road,
                        bounds(code),
                        MultiLineStringGeometry.from(course.get()),
                        TraceSource.OPENSTREETMAP,
                        townSlugs(road));
            }
            var outline = kilometres.outline(code);
            return RoadDetail.of(
                    road,
                    bounds(code),
                    MultiLineStringGeometry.from(outline.orElse(null)),
                    outline.isPresent() ? TraceSource.KILOMETRE_POINTS : null,
                    townSlugs(road));
        });
    }

    /**
     * The lines to draw several roads with on one map, in the order asked and each once: a road whole,
     * or the stretch of it asked for. A road the catalogue does not hold, or that nothing places, is
     * left out: a visitor's list of followed roads may name one that is no longer here. A stretch that
     * nothing places along its road is drawn as the whole road, which holds it, and says so.
     */
    List<RoadTrace> traces(List<RoadStretch> asked) {
        Set<RoadCode> known = codes();
        Map<RoadCode, CourseStretch.Ends> ends =
                asked.stream().allMatch(RoadStretch::isWhole) ? Map.of() : kilometreEnds();
        return asked.stream()
                .distinct()
                .filter(stretch -> known.contains(stretch.road()))
                .flatMap(stretch -> trace(stretch, ends.get(stretch.road())).stream())
                .toList();
    }

    private Optional<RoadTrace> trace(RoadStretch asked, CourseStretch.@Nullable Ends ends) {
        RoadCode code = asked.road();
        Optional<MultiLineString> course = courses.course(code).map(RoadCatalog::lighter);
        Double from = asked.from();
        Double to = asked.to();
        if (from != null && to != null && to - from >= SHORTEST_STRETCH_KM) {
            // Along its course, or through the kilometre points themselves when the map does not have the road.
            Optional<MultiLineString> stretch = course.isPresent()
                    ? CourseStretch.of(course.get(), code, from, to, kilometres, ends)
                    : kilometres.trace(code, from, to).map(RoadCatalog::alone);
            if (stretch.isPresent()) {
                return Optional.of(new RoadTrace(code.value(), from, to, MultiLineStringGeometry.from(stretch.get())));
            }
        }
        return course.or(() -> kilometres.outline(code).map(RoadCatalog::lighter))
                .map(line -> new RoadTrace(code.value(), null, null, MultiLineStringGeometry.from(line)));
    }

    /** Each road's first and last kilometre points: where the line through them ends. */
    private Map<RoadCode, CourseStretch.Ends> kilometreEnds() {
        Map<RoadCode, CourseStretch.Ends> ends = new HashMap<>();
        for (KilometreLocation point : kilometres.points()) {
            ends.merge(
                    point.road(),
                    new CourseStretch.Ends(point.km(), point.km()),
                    (known, next) -> new CourseStretch.Ends(
                            Math.min(known.first(), next.first()), Math.max(known.last(), next.last())));
        }
        return ends;
    }

    private static MultiLineString alone(LineString line) {
        return line.getFactory().createMultiLineString(new LineString[] {line});
    }

    /**
     * A line without the vertices that move it less than about ten metres: half of them, on the
     * courses OpenStreetMap gives. Drawn a few pixels wide among other roads it looks the same.
     */
    private static MultiLineString lighter(MultiLineString line) {
        Geometry simplified = DouglasPeuckerSimplifier.simplify(line, TRACE_TOLERANCE_DEGREES);
        if (simplified instanceof MultiLineString lines && !lines.isEmpty()) {
            return lines;
        }
        if (simplified instanceof LineString one && !one.isEmpty()) {
            return line.getFactory().createMultiLineString(new LineString[] {one});
        }
        return line;
    }

    /**
     * Each town under the name its own page gives it. The history names municipalities as the feeds
     * spell them: Donostia-San Sebastián, Legutiano or Salvatierra/Agurain for what the municipal
     * limits call Donostia/San Sebastián, Legutio and Agurain/Salvatierra. One town under two
     * spellings is listed once, and a place that is no municipality keeps the name it came with.
     */
    private List<String> asTheyAreCalled(List<String> names) {
        return names.stream()
                .map(name -> towns.named(name).map(Town::name).orElse(name))
                .distinct()
                .toList();
    }

    /**
     * Which municipality each of the road's towns is, to link its page. The ends of a course are
     * named after villages, which are towns of their own only sometimes.
     */
    private Map<String, String> townSlugs(Road road) {
        Map<String, String> slugs = new LinkedHashMap<>();
        for (String name : road.towns()) {
            towns.named(name).ifPresent(town -> slugs.put(name, town.slug()));
        }
        return java.util.Collections.unmodifiableMap(slugs);
    }

    /** Where every road's known kilometre points are, road by road. */
    List<RoadKilometres> kilometres() {
        return RoadKilometres.group(kilometres.points());
    }

    private @Nullable BoundingBox bounds(RoadCode code) {
        Envelope extent = new Envelope();
        Stream.of(
                        courses.course(code).map(course -> course.getEnvelopeInternal()),
                        kilometres.extent(code),
                        cameras.extent(code))
                .flatMap(Optional::stream)
                .forEach(extent::expandToInclude);
        if (extent.isNull()) {
            return null;
        }
        extent.expandBy(MARGIN);
        return new BoundingBox(
                round(extent.getMinX()), round(extent.getMinY()), round(extent.getMaxX()), round(extent.getMaxY()));
    }

    /** To a tenth of a metre or so: more digits would only be the noise of the arithmetic. */
    private static double round(double degrees) {
        return Math.round(degrees * 1e6) / 1e6;
    }

    private Road merge(
            RoadCode code,
            @Nullable RoadIncidents incidents,
            @Nullable RoadCameras cameras,
            @Nullable RoadHistorySummary history,
            long historySince,
            @Nullable KilometreLocation firstKilometre,
            @Nullable KilometreLocation lastKilometre) {
        // From wherever anything was seen on it, and from its kilometre points: a road with no history
        // under its name was told by where the incidents of the day happened to be, and the A-636,
        // which goes from kilometre 0 to 22, read as a road from 1 to 4.
        Double kmMin = min(
                min(
                        min(incidents == null ? null : incidents.kmMin(), cameras == null ? null : cameras.kmMin()),
                        history == null ? null : history.kmMin()),
                firstKilometre == null ? null : (double) firstKilometre.km());
        Double kmMax = max(
                max(
                        max(incidents == null ? null : incidents.kmMax(), cameras == null ? null : cameras.kmMax()),
                        history == null ? null : history.kmMax()),
                lastKilometre == null ? null : (double) lastKilometre.km());
        return Road.of(
                code,
                kmMin,
                kmMax,
                incidents == null ? 0 : incidents.active(),
                incidents == null ? 0 : incidents.upcoming(),
                cameras == null ? 0 : cameras.cameras(),
                history == null ? 0 : history.incidents(),
                incidents == null || incidents.started() < ENOUGH_TO_TELL || historySince * 10 >= incidents.started(),
                asTheyAreCalled(towns(code, firstKilometre, lastKilometre, history)));
    }

    /**
     * The municipalities along the road from its history, from its first kilometre; when the history
     * knows fewer than two, the towns or villages at the ends of its course, the one nearer the road's
     * lowest kilometre point first. Without one, the order is the course's own: the road then has no
     * known direction either, which is what that order would tell.
     *
     * <p>The history may name the towns of one part of the road only: the A-1's are Armiñón to
     * Vitoria-Gasteiz, its kilometres 328 to 353, and the road goes on to kilometre 391. An end that
     * lies well beyond the towns is named after the place at the road's first or last kilometre point,
     * so that the road is not called by where its incidents happen to be. Not after the end of its
     * course, which may leave the Basque Country: the A-1's is by Etxegarate, in Gipuzkoa.
     */
    private List<String> towns(
            RoadCode code,
            @Nullable KilometreLocation firstKilometre,
            @Nullable KilometreLocation lastKilometre,
            @Nullable RoadHistorySummary history) {
        List<String> fromHistory = history == null ? List.of() : history.towns();
        if (fromHistory.size() >= 2) {
            List<String> towns = new ArrayList<>(fromHistory);
            if (firstKilometre != null
                    && history.firstTownKm() != null
                    && history.firstTownKm() - firstKilometre.km() > BEYOND_ITS_TOWNS_KM) {
                placeAt(firstKilometre).filter(place -> isNew(place, towns)).ifPresent(towns::addFirst);
            }
            if (lastKilometre != null
                    && history.lastTownKm() != null
                    && lastKilometre.km() - history.lastTownKm() > BEYOND_ITS_TOWNS_KM) {
                placeAt(lastKilometre).filter(place -> isNew(place, towns)).ifPresent(towns::addLast);
            }
            return List.copyOf(towns);
        }
        return courses.ends(code)
                .map(ends -> firstKilometre == null
                        ? ends
                        : ends.from(WGS84.createPoint(
                                new Coordinate(firstKilometre.longitude(), firstKilometre.latitude()))))
                .map(ends -> Stream.of(ends.one().place(), ends.other().place())
                        .filter(java.util.Objects::nonNull)
                        .distinct()
                        .toList())
                .filter(named -> named.size() > fromHistory.size())
                .orElse(fromHistory);
    }

    private Optional<String> placeAt(KilometreLocation kilometre) {
        return courses.placeAt(WGS84.createPoint(new Coordinate(kilometre.longitude(), kilometre.latitude())));
    }

    /**
     * Whether no town of the list is that place under another spelling: OpenStreetMap's "Moreda de
     * Álava/Moreda Araba" is the history's "Moreda de Alava", and its Oion the history's "Oyón-Oion".
     */
    static boolean isNew(String place, List<String> towns) {
        Set<String> names = names(place);
        return towns.stream().noneMatch(town -> names(town).stream().anyMatch(names::contains));
    }

    private static Set<String> names(String place) {
        String plain = Normalizer.normalize(place, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT);
        return Arrays.stream(plain.split("[/-]"))
                .map(String::strip)
                .filter(name -> !name.isEmpty())
                .collect(Collectors.toSet());
    }

    private static @Nullable Double min(@Nullable Double a, @Nullable Double b) {
        if (a == null || b == null) {
            return a == null ? b : a;
        }
        return Math.min(a, b);
    }

    private static @Nullable Double max(@Nullable Double a, @Nullable Double b) {
        if (a == null || b == null) {
            return a == null ? b : a;
        }
        return Math.max(a, b);
    }
}
