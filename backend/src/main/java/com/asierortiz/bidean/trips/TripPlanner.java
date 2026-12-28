package com.asierortiz.bidean.trips;

import com.asierortiz.bidean.feeds.FeedRoute;
import com.asierortiz.bidean.history.KilometreIndex;
import com.asierortiz.bidean.history.NearestKilometre;
import com.asierortiz.bidean.shared.GeoJson.MultiLineStringGeometry;
import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.shared.TravelDirection;
import com.asierortiz.bidean.trips.Trip.OtherRoad;
import com.asierortiz.bidean.trips.Trip.TripRoute;
import com.asierortiz.bidean.trips.Trip.TripStretch;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.simplify.DouglasPeuckerSimplifier;

/**
 * Tells a drive in Bidean's terms. Of everything the routing engine drives along, it keeps the roads
 * Bidean knows, each as one stretch, with the kilometre points at which the drive joins and leaves
 * it and the way it is driven. A road driven for less than half a kilometre is left out: the last
 * metres into a town are along three roads as often as along one.
 *
 * <p>The map and the feeds do not always call a road the same. What counts is what the feeds call
 * it, since it is under that name that an incident on it is published: so a stretch is told under
 * the name the map gives it only where that road's kilometre points lie along it, and otherwise
 * under the name of the road whose kilometre points do. Four cases were found on the first drives
 * tried against the real kilometre points, on 28 Dec 2026:
 *
 * <ul>
 *   <li>a road that changes its name on the way: eastbound from Bilbao the map writes A-8 on one
 *       carriageway for 40 km, where the A-8's kilometre points go no farther than its kilometre
 *       106 and the AP-8's carry on from there;
 *   <li>a carriageway with two names, of which the feeds use one: between Donostia/San Sebastián and
 *       Irun the map writes AP-1 and AP-8, and the AP-1's kilometre points are 45 km away;
 *   <li>a road with no code on the map, or none that is one: westbound from Donostia/San Sebastián
 *       47 km of the AP-8 carried {@code DO} for a code;
 *   <li>kilometre points that do not span what was driven: 12.4 km of the N-240 from Vitoria-Gasteiz
 *       towards Durango, where those found at its two ends are 6.4 apart. The road then counts as a
 *       whole, so that more is told of than is driven, never less.
 * </ul>
 *
 * <p>A fifth came with the first drive somebody else tried, from Vitoria-Gasteiz to Beasain: a code
 * Bidean has no page under, for a road it has one for. The map calls AP-636 what the live feed calls
 * A-636, and 22 km of that drive went untold. Such a code is read as the road whose kilometre posts
 * its own share ({@link RenamedRoads}), and its posts count as that road's: so are the stretches
 * the Provincial Council of Bizkaia renumbered, which the feeds publish under their old numbers.
 *
 * <p>And a sixth with the first drives asked of the live site, the day it went out: a road that
 * changes its name beyond a stretch that is nobody's. From Vitoria-Gasteiz to Donostia/San Sebastián
 * off the toll roads the map writes A-1 for 93 km. The A-1's kilometre points end at the border of
 * Álava, the feeds call the road N-1 in Gipuzkoa, and the 14 km of Navarra between them have no
 * kilometre point of any road of Bidean's: the drive was told as the A-1 as a whole, and the N-1 not
 * at all. Each is now told as far as its own points go, and what lies between under neither.
 */
final class TripPlanner {

    /** A road driven for less than this is not told. */
    static final double SHORTEST_STRETCH_METRES = 500;

    /**
     * Two parts of one road with no more than this driven between them are one stretch: a roundabout
     * carries no road's code, and neither does a town crossed along its streets. Farther apart, the
     * drive left the road and came back to it, and what lies between was not driven.
     */
    static final double JOINED_WITHIN_METRES = 2000;

    /**
     * The end of a stretch is on the road the map names when it lies this near the line of that road's
     * kilometre points: they are a kilometre apart, the road bends between them, and the first of them
     * may be some way along it.
     */
    static final double ON_ITS_ROAD_WITHIN_METRES = 2000;

    /** A road the map does not name is the one driven only when its kilometre points pass this near. */
    static final double ON_ANOTHER_WITHIN_METRES = 300;

    /**
     * A stretch the map gives no road code is looked at only from this length: a motorway whose code
     * the map lacks, or has mistyped, goes on for kilometres, and a street or a slip road beside a
     * road does not.
     */
    static final double UNNAMED_FROM_METRES = 2000;

    /** How far the line a stretch is drawn with may stray from the one driven, in degrees: some ten metres. */
    static final double LINE_TOLERANCE_DEGREES = 0.0001;

    private final Set<RoadCode> known;
    private final KilometreIndex kilometres;
    private final Map<RoadCode, RoadCode> renamed;

    /**
     * What the drive goes along between two names of one road, where neither has its kilometre
     * points: told under no road, with the streets, and drawn with them.
     */
    private final List<LineString> between = new ArrayList<>();

    private double betweenMetres;

    private TripPlanner(Set<RoadCode> known, KilometreIndex kilometres, Map<RoadCode, RoadCode> renamed) {
        this.known = known;
        this.kilometres = kilometres;
        this.renamed = renamed;
    }

    /**
     * @param known the roads Bidean has a page for: nothing is told of any other
     * @param kilometres where each road's kilometre points are
     * @param renamed the codes Bidean has no page under that are roads it has one for, each with that
     *     road ({@link RenamedRoads})
     */
    static TripRoute plan(
            FeedRoute route, Set<RoadCode> known, KilometreIndex kilometres, Map<RoadCode, RoadCode> renamed) {
        return new TripPlanner(known, kilometres, renamed).plan(route);
    }

    /** The roads of a way of making the drive, in order: two ways along the same roads are one. */
    static List<String> roads(TripRoute route) {
        return route.stretches().stream().map(TripStretch::road).toList();
    }

    private TripRoute plan(FeedRoute route) {
        List<FeedRoute.Step> steps = route.steps();
        List<Run> runs = runs(steps);

        // First the roads whose own kilometre points lie along the stretch the map gives them.
        Map<Run, Told> onItsRoad = new HashMap<>();
        Set<Integer> placed = new HashSet<>();
        for (Run run : runs) {
            onItsRoad(run).ifPresent(told -> {
                onItsRoad.put(run, told);
                placed.addAll(run.steps);
            });
        }
        List<Told> told = new ArrayList<>();
        for (Run run : runs) {
            Told own = onItsRoad.get(run);
            if (own != null) {
                told.add(own);
            } else if (!placed.containsAll(run.steps)) {
                told.addAll(otherwise(run));
            }
            // Else a carriageway with two names, known here by the other one: told once, under that.
        }
        told.sort(Comparator.comparingDouble(Told::startsAt));

        List<TripStretch> stretches = new ArrayList<>();
        Set<Integer> along = new HashSet<>();
        for (Told stretch : joined(told)) {
            if (stretch.metres() >= SHORTEST_STRETCH_METRES) {
                stretches.add(stretch.stretch());
                along.addAll(stretch.steps());
            }
        }
        // By its steps, so that a carriageway two roads share is not counted twice; less what of them
        // lies between two names of a road, under neither.
        double metres = along.stream().mapToDouble(i -> steps.get(i).metres()).sum() - betweenMetres;
        return new TripRoute(
                tenths(route.metres() / 1000),
                (int) Math.round(route.seconds() / 60),
                steps.stream().anyMatch(FeedRoute.Step::toll),
                List.copyOf(stretches),
                tenths(Math.max(0, route.metres() - metres) / 1000),
                otherRoads(steps, along),
                otherLine(steps, along, between));
    }

    /**
     * The roads driven that Bidean has no page for, with what is driven of each, in the order they
     * are driven: those the map gives a code that is no road of Bidean's under any name. One driven
     * for less than a road is told from is left out, like any other.
     */
    private List<OtherRoad> otherRoads(List<FeedRoute.Step> steps, Set<Integer> along) {
        Map<RoadCode, Double> driven = new LinkedHashMap<>();
        for (int i = 0; i < steps.size(); i++) {
            FeedRoute.Step step = steps.get(i);
            if (along.contains(i)) {
                continue;
            }
            step.roads().stream()
                    .filter(code -> !known.contains(code) && !renamed.containsKey(code))
                    .findFirst()
                    .ifPresent(code -> driven.merge(code, step.metres(), Double::sum));
        }
        return driven.entrySet().stream()
                .filter(road -> road.getValue() >= SHORTEST_STRETCH_METRES)
                .map(road -> new OtherRoad(road.getKey().value(), tenths(road.getValue() / 1000)))
                .toList();
    }

    /**
     * Everything the drive goes along that is no road told, as it is driven: its streets, its slip
     * roads and the roads Bidean has no page for, each run of them one line. Null when there is none.
     */
    private static @Nullable MultiLineStringGeometry otherLine(
            List<FeedRoute.Step> steps, Set<Integer> along, List<LineString> between) {
        List<LineString> lines = new ArrayList<>();
        between.forEach(line -> lines.add(lighter(line)));
        List<Coordinate> run = new ArrayList<>();
        for (int i = 0; i <= steps.size(); i++) {
            if (i < steps.size() && !along.contains(i)) {
                // One step ends where the next begins: that vertex is kept once.
                for (Coordinate vertex : steps.get(i).path().getCoordinates()) {
                    if (run.isEmpty() || !run.getLast().equals2D(vertex)) {
                        run.add(vertex);
                    }
                }
            } else {
                if (run.size() >= 2) {
                    lines.add(lighter(
                            steps.getFirst().path().getFactory().createLineString(run.toArray(Coordinate[]::new))));
                }
                run.clear();
            }
        }
        return lines.isEmpty()
                ? null
                : MultiLineStringGeometry.from(
                        lines.getFirst().getFactory().createMultiLineString(lines.toArray(LineString[]::new)));
    }

    /** A line without the vertices that move it less than some ten metres, as a map draws it. */
    private static LineString lighter(LineString line) {
        return DouglasPeuckerSimplifier.simplify(line, LINE_TOLERANCE_DEGREES) instanceof LineString simpler
                        && !simpler.isEmpty()
                ? simpler
                : line;
    }

    /** Each known road as the map names it along the drive, from where the drive joins it to where it leaves it. */
    private List<Run> runs(List<FeedRoute.Step> steps) {
        List<Run> runs = new ArrayList<>();
        Map<RoadCode, Run> latest = new HashMap<>();
        double driven = 0;
        for (int i = 0; i < steps.size(); i++) {
            FeedRoute.Step step = steps.get(i);
            Set<RoadCode> along = new HashSet<>();
            for (RoadCode named : roads(step)) {
                // Under the code the map gives it, or the one Bidean has its page under.
                RoadCode road = known.contains(named) ? named : renamed.get(named);
                if (road == null) {
                    continue;
                }
                Run run = latest.get(road);
                if (run == null || driven - run.endsAt > JOINED_WITHIN_METRES) {
                    run = new Run(road, step.from(), driven);
                    runs.add(run);
                    latest.put(road, run);
                }
                run.names.add(named);
                if (!along.add(road)) {
                    // The map gave the step both of the road's codes: it is driven once.
                    continue;
                }
                run.to = step.to();
                run.metres += step.metres();
                run.endsAt = driven + step.metres();
                run.steps.add(i);
                run.paths.add(step.path());
            }
            driven += step.metres();
        }
        return runs;
    }

    /**
     * The roads a step is driven along: those whose code the map gives it, or, for a long one the map
     * gives none, the road whose kilometre points lie along it, if one's do.
     */
    private List<RoadCode> roads(FeedRoute.Step step) {
        if (!step.roads().isEmpty() || step.metres() < UNNAMED_FROM_METRES) {
            return step.roads();
        }
        return another(
                        null,
                        step.from(),
                        step.to(),
                        step.metres() / 1000,
                        ON_ANOTHER_WITHIN_METRES,
                        ON_ANOTHER_WITHIN_METRES)
                .map(along -> List.of(along.road()))
                .orElse(List.of());
    }

    /** The stretch under the name the map gives it, when that road's kilometre points lie along it. */
    private Optional<Told> onItsRoad(Run run) {
        Optional<NearestKilometre> from = at(run, run.from);
        Optional<NearestKilometre> to = at(run, run.to);
        if (from.isEmpty() || to.isEmpty()) {
            return Optional.empty();
        }
        boolean along = from.get().metres() <= ON_ITS_ROAD_WITHIN_METRES
                && to.get().metres() <= ON_ITS_ROAD_WITHIN_METRES
                && plausible(Math.abs(to.get().km() - from.get().km()), run.metres / 1000);
        return along ? Optional.of(run.told(run.road, from.get(), to.get())) : Optional.empty();
    }

    /**
     * A stretch whose road's kilometre points do not lie along it: under two names when the road
     * changes its name on the way, under another when another road's kilometre points lie along it,
     * and else as the road the map names, as a whole.
     */
    private List<Told> otherwise(Run run) {
        Optional<NearestKilometre> from = at(run, run.from);
        Optional<NearestKilometre> to = at(run, run.to);
        if (from.isPresent() && to.isPresent()) {
            boolean joins = from.get().metres() <= ON_ITS_ROAD_WITHIN_METRES;
            boolean leaves = to.get().metres() <= ON_ITS_ROAD_WITHIN_METRES;
            if (joins != leaves) {
                List<Told> two = changingName(run, from.get(), to.get(), joins);
                if (!two.isEmpty()) {
                    return two;
                }
            }
        }
        return List.of(another(
                        run.road,
                        run.from,
                        run.to,
                        run.metres / 1000,
                        ON_ANOTHER_WITHIN_METRES,
                        ON_ANOTHER_WITHIN_METRES)
                .map(other -> run.told(other.road(), other.from(), other.to()))
                .orElseGet(run::whole));
    }

    /**
     * The kilometre of a stretch's road nearest to a point: by the road's own posts, and by those of
     * any other code the map gave it there, which are the same posts under another name.
     */
    private Optional<NearestKilometre> at(Run run, Point point) {
        return run.names.stream()
                .map(name -> kilometres.kilometreAt(name, point))
                .flatMap(Optional::stream)
                .min(Comparator.comparingDouble(NearestKilometre::metres));
    }

    /**
     * A stretch that starts on the road the map names and ends beyond its last kilometre point, or
     * the other way round: the named road as far as its kilometre points go, and from there the road
     * whose kilometre points carry on to the other end. Empty when no road's do.
     *
     * @param joins whether it is the start that is on the named road
     */
    private List<Told> changingName(Run run, NearestKilometre from, NearestKilometre to, boolean joins) {
        NearestKilometre onIt = joins ? from : to;
        // The nearest of its kilometre points to the other end is the last it has that way.
        double last = (joins ? to : from).km();
        double own = Math.abs(last - onIt.km());
        double driven = run.metres / 1000;
        Optional<Point> turn = run.names.stream()
                .map(name -> kilometres.locate(name, last))
                .flatMap(Optional::stream)
                .findFirst();
        if (turn.isEmpty() || own > driven + 1) {
            return List.of();
        }
        double rest = Math.max(0, driven - own);
        Optional<Placed> carriesOn = joins
                ? another(run.road, turn.get(), run.to, rest, ON_ITS_ROAD_WITHIN_METRES, ON_ANOTHER_WITHIN_METRES)
                : another(run.road, run.from, turn.get(), rest, ON_ANOTHER_WITHIN_METRES, ON_ITS_ROAD_WITHIN_METRES);
        if (carriesOn.isEmpty()) {
            return pastAStretchOfNoRoad(run, onIt, joins);
        }
        Placed other = carriesOn.get();
        NearestKilometre end = new NearestKilometre(last, 0);
        double ownMetres = Math.min(run.metres, own * 1000);
        double restMetres = run.metres - ownMetres;
        Set<Integer> steps = Set.copyOf(run.steps);
        // What is driven before the road changes its name, and what after.
        List<List<LineString>> halves = cut(run.paths, turn.get().getCoordinate());
        List<LineString> before = halves.get(0);
        List<LineString> after = halves.get(1);
        if (joins) {
            double changes = run.startsAt + ownMetres;
            return List.of(
                    new Told(run.road, onIt, end, before, ownMetres, run.startsAt, changes, steps),
                    new Told(other.road(), other.from(), other.to(), after, restMetres, changes, run.endsAt, steps));
        }
        double changes = run.startsAt + restMetres;
        return List.of(
                new Told(other.road(), other.from(), other.to(), before, restMetres, run.startsAt, changes, steps),
                new Told(run.road, end, onIt, after, ownMetres, changes, run.endsAt, steps));
    }

    /**
     * The same, where the road carries on under its other name some way off, beyond a stretch with no
     * kilometre point of any road of Bidean's: the named road as far as its own go, the other from
     * where its own begin, and what lies between kept apart, to be told under neither. Where each
     * one's points end is looked for along the line that is driven, vertex by vertex: the nearest of a
     * road's kilometre points to the far end of a drive is not always the last it has that way, and
     * on the bends below Etxegarate the N-1's is three kilometres short of it. Empty when no road's
     * kilometre points lie along the far end.
     *
     * @param onIt the kilometre of the named road at the end of the stretch that is on it
     */
    private List<Told> pastAStretchOfNoRoad(Run run, NearestKilometre onIt, boolean joins) {
        // As they are driven away from the end that is on the named road.
        List<Coordinate> vertices = vertices(run.paths);
        if (!joins) {
            vertices = vertices.reversed();
        }
        double whole = length(run.paths);
        int ends = -1;
        NearestKilometre last = null;
        for (int i = 0; i < vertices.size(); i++) {
            Optional<NearestKilometre> by = at(run, run.from.getFactory().createPoint(vertices.get(i)));
            if (by.isPresent() && by.get().metres() <= ON_ANOTHER_WITHIN_METRES) {
                ends = i;
                last = by.get();
            }
        }
        if (last == null || whole <= 0) {
            return List.of();
        }
        Point far = joins ? run.to : run.from;
        RoadCode other = null;
        NearestKilometre farEnd = null;
        NearestKilometre nearEnd = null;
        Coordinate begins = null;
        for (RoadCode road : known) {
            Optional<NearestKilometre> there =
                    road.equals(run.road) ? Optional.empty() : kilometres.kilometreAt(road, far);
            if (there.isEmpty() || there.get().metres() > ON_ANOTHER_WITHIN_METRES) {
                continue;
            }
            // Where its own kilometre points begin: the first vertex beyond the named road's that lies by them.
            for (int i = ends + 1; i < vertices.size(); i++) {
                Optional<NearestKilometre> by =
                        kilometres.kilometreAt(road, run.from.getFactory().createPoint(vertices.get(i)));
                if (by.isEmpty() || by.get().metres() > ON_ANOTHER_WITHIN_METRES) {
                    continue;
                }
                boolean nearer = farEnd == null
                        || there.get().metres() < farEnd.metres()
                        || (there.get().metres() == farEnd.metres() && road.compareTo(other) < 0);
                double driven = run.metres * length(beyond(run.paths, vertices.get(i), joins)) / whole / 1000;
                if (nearer && plausible(Math.abs(there.get().km() - by.get().km()), driven)) {
                    other = road;
                    farEnd = there.get();
                    nearEnd = new NearestKilometre(by.get().km(), 0);
                    begins = vertices.get(i);
                }
                break;
            }
        }
        if (other == null) {
            return List.of();
        }
        Coordinate turn = vertices.get(ends);
        List<List<LineString>> atTheTurn = cut(run.paths, turn);
        List<LineString> ownLines = joins ? atTheTurn.get(0) : atTheTurn.get(1);
        List<LineString> otherLines = beyond(run.paths, begins, joins);
        // What the engine reckons the stretch at, shared out by the length of each part's line.
        double ownMetres = run.metres * length(ownLines) / whole;
        double otherMetres = run.metres * length(otherLines) / whole;
        List<List<LineString>> pastTheTurn = cut(joins ? atTheTurn.get(1) : atTheTurn.get(0), begins);
        between.addAll(joins ? pastTheTurn.get(0) : pastTheTurn.get(1));
        betweenMetres += Math.max(0, run.metres - ownMetres - otherMetres);
        NearestKilometre end = new NearestKilometre(last.km(), 0);
        Set<Integer> steps = Set.copyOf(run.steps);
        if (joins) {
            return List.of(
                    new Told(run.road, onIt, end, ownLines, ownMetres, run.startsAt, run.startsAt + ownMetres, steps),
                    new Told(
                            other,
                            nearEnd,
                            farEnd,
                            otherLines,
                            otherMetres,
                            run.endsAt - otherMetres,
                            run.endsAt,
                            steps));
        }
        return List.of(
                new Told(
                        other,
                        farEnd,
                        nearEnd,
                        otherLines,
                        otherMetres,
                        run.startsAt,
                        run.startsAt + otherMetres,
                        steps),
                new Told(run.road, end, onIt, ownLines, ownMetres, run.endsAt - ownMetres, run.endsAt, steps));
    }

    /** What of a stretch's lines lies beyond one of their vertices, towards the end the stretch is driven to or from. */
    private static List<LineString> beyond(List<LineString> paths, Coordinate vertex, boolean towardsItsEnd) {
        List<List<LineString>> halves = cut(paths, vertex);
        return towardsItsEnd ? halves.get(1) : halves.get(0);
    }

    /** The vertices of some lines in order, the one two of them share kept once. */
    private static List<Coordinate> vertices(List<LineString> lines) {
        List<Coordinate> vertices = new ArrayList<>();
        for (LineString line : lines) {
            for (Coordinate vertex : line.getCoordinates()) {
                if (vertices.isEmpty() || !vertices.getLast().equals2D(vertex)) {
                    vertices.add(vertex);
                }
            }
        }
        return vertices;
    }

    /** How long some lines are, to weigh one part of a stretch against another: in no unit that is told. */
    private static double length(List<LineString> lines) {
        double length = 0;
        for (LineString line : lines) {
            Coordinate[] vertices = line.getCoordinates();
            for (int i = 1; i < vertices.length; i++) {
                double x = (vertices[i].x - vertices[i - 1].x)
                        * Math.cos(Math.toRadians((vertices[i].y + vertices[i - 1].y) / 2));
                double y = vertices[i].y - vertices[i - 1].y;
                length += Math.sqrt(x * x + y * y);
            }
        }
        return length;
    }

    /**
     * The lines of a stretch cut in two at the point of them nearest to another: what comes before
     * it, and what comes after.
     */
    static List<List<LineString>> cut(List<LineString> paths, Coordinate at) {
        int nearestPath = 0;
        int nearestVertex = 0;
        double nearest = Double.POSITIVE_INFINITY;
        for (int i = 0; i < paths.size(); i++) {
            Coordinate[] vertices = paths.get(i).getCoordinates();
            for (int j = 0; j < vertices.length; j++) {
                double away = vertices[j].distance(at);
                if (away < nearest) {
                    nearest = away;
                    nearestPath = i;
                    nearestVertex = j;
                }
            }
        }
        List<LineString> before = new ArrayList<>(paths.subList(0, nearestPath));
        List<LineString> after = new ArrayList<>();
        if (!paths.isEmpty()) {
            LineString whole = paths.get(nearestPath);
            Coordinate[] vertices = whole.getCoordinates();
            if (nearestVertex >= 1) {
                before.add(whole.getFactory()
                        .createLineString(java.util.Arrays.copyOfRange(vertices, 0, nearestVertex + 1)));
            }
            if (nearestVertex < vertices.length - 1) {
                after.add(whole.getFactory()
                        .createLineString(java.util.Arrays.copyOfRange(vertices, nearestVertex, vertices.length)));
            }
            after.addAll(paths.subList(nearestPath + 1, paths.size()));
        }
        return List.of(List.copyOf(before), List.copyOf(after));
    }

    /**
     * The known road, other than the one the map names, whose kilometre points lie along a stretch:
     * near both its ends, and as far apart there as the stretch is long. The nearest, when several do.
     *
     * @param named the road the map names there; null when it names none
     */
    private Optional<Placed> another(
            @Nullable RoadCode named, Point from, Point to, double drivenKm, double fromWithin, double toWithin) {
        Placed best = null;
        for (RoadCode road : known) {
            if (road.equals(named)) {
                continue;
            }
            Optional<NearestKilometre> start = kilometres.kilometreAt(road, from);
            Optional<NearestKilometre> end = kilometres.kilometreAt(road, to);
            if (start.isEmpty()
                    || end.isEmpty()
                    || start.get().metres() > fromWithin
                    || end.get().metres() > toWithin
                    || !plausible(Math.abs(end.get().km() - start.get().km()), drivenKm)) {
                continue;
            }
            Placed found = new Placed(road, start.get(), end.get());
            if (best == null
                    || found.off() < best.off()
                    || (found.off() == best.off() && road.compareTo(best.road()) < 0)) {
                best = found;
            }
        }
        return Optional.ofNullable(best);
    }

    /** Consecutive stretches of one road with little driven between them, as one. */
    private static List<Told> joined(List<Told> told) {
        List<Told> joined = new ArrayList<>();
        Map<RoadCode, Integer> latest = new HashMap<>();
        for (Told stretch : told) {
            Integer at = latest.get(stretch.road());
            if (at != null && stretch.startsAt() - joined.get(at).endsAt() <= JOINED_WITHIN_METRES) {
                joined.set(at, joined.get(at).with(stretch));
            } else {
                latest.put(stretch.road(), joined.size());
                joined.add(stretch);
            }
        }
        return joined;
    }

    /**
     * Whether the kilometre points found at the two ends of a stretch can be believed: they are about
     * as far apart as the stretch is long, give or take a kilometre and a quarter of it. Where a
     * road's kilometres are counted from somewhere else, or are not known along the stretch, they
     * are not.
     */
    static boolean plausible(double spanKm, double drivenKm) {
        return spanKm >= 0.2 && Math.abs(spanKm - drivenKm) <= 1 + drivenKm / 4;
    }

    private static double tenths(double value) {
        return Math.round(value * 10) / 10.0;
    }

    /** One road as the map names it along the drive. */
    private static final class Run {

        final RoadCode road;
        /** The codes whose kilometre posts are this road's: its own, and any other the map gave it here. */
        final Set<RoadCode> names = new LinkedHashSet<>();

        final Point from;
        final List<Integer> steps = new ArrayList<>();
        /** The line of each of those steps, as it is driven. */
        final List<LineString> paths = new ArrayList<>();
        /** How much of the drive was behind when it joined the road, and when it last left it. */
        final double startsAt;

        double endsAt;
        Point to;
        double metres;

        Run(RoadCode road, Point from, double startsAt) {
            this.road = road;
            this.names.add(road);
            this.from = from;
            this.to = from;
            this.startsAt = startsAt;
            this.endsAt = startsAt;
        }

        Told told(RoadCode as, NearestKilometre start, NearestKilometre end) {
            return new Told(as, start, end, List.copyOf(paths), metres, startsAt, endsAt, Set.copyOf(steps));
        }

        Told whole() {
            return new Told(road, null, null, List.copyOf(paths), metres, startsAt, endsAt, Set.copyOf(steps));
        }
    }

    /** A road whose kilometre points lie along a stretch, with the nearest of them to each of its ends. */
    private record Placed(RoadCode road, NearestKilometre from, NearestKilometre to) {

        double off() {
            return from.metres() + to.metres();
        }
    }

    /**
     * A stretch as it is told: under the name the feeds give the road, with the kilometre points at
     * its two ends where they are known.
     *
     * @param paths the lines it is driven along, in order
     * @param steps the steps of the drive it is made of
     */
    private record Told(
            RoadCode road,
            @Nullable NearestKilometre from,
            @Nullable NearestKilometre to,
            List<LineString> paths,
            double metres,
            double startsAt,
            double endsAt,
            Set<Integer> steps) {

        /**
         * This stretch and one of the same road that starts no earlier, as one; as a whole when either
         * is. What the two share of the drive is counted once: a carriageway with two names is told
         * both as its own road and as where the other one carries on.
         */
        Told with(Told next) {
            Set<Integer> both = new HashSet<>(steps);
            both.addAll(next.steps);
            boolean kilometres = from != null && to != null && next.from != null && next.to != null;
            boolean further = next.endsAt > endsAt;
            double length = next.endsAt - next.startsAt;
            double shared = Math.max(0, Math.min(endsAt, next.endsAt) - next.startsAt);
            double more = length <= 0 ? 0 : next.metres * (1 - Math.min(1, shared / length));
            return new Told(
                    road,
                    kilometres ? from : null,
                    kilometres ? (further ? next.to : to) : null,
                    drawnWith(next, shared),
                    metres + more,
                    startsAt,
                    Math.max(endsAt, next.endsAt),
                    both);
        }

        /**
         * With each kilometre moved outwards by as far as its end lies from the line of the kilometre
         * points: the drive joins a road before the first of them as often as on it, and what is told
         * of has to take in all that is driven.
         */
        TripStretch stretch() {
            double km = tenths(metres / 1000);
            MultiLineStringGeometry line = drawn();
            if (from == null || to == null) {
                return new TripStretch(road.value(), null, null, null, km, line);
            }
            int way = to.km() > from.km() ? 1 : -1;
            return new TripStretch(
                    road.value(),
                    tenths(Math.max(0, from.km() - way * from.metres() / 1000)),
                    tenths(Math.max(0, to.km() + way * to.metres() / 1000)),
                    way > 0 ? TravelDirection.INCREASING : TravelDirection.DECREASING,
                    km,
                    line);
        }

        /**
         * The lines of this stretch and of the next of its road, in order. Where the two share some of
         * the drive, a carriageway told twice, the lines of the one that covers more of it: the same
         * road is not drawn twice.
         */
        private List<LineString> drawnWith(Told next, double shared) {
            if (shared > 0) {
                return next.endsAt - next.startsAt > endsAt - startsAt ? next.paths : paths;
            }
            List<LineString> both = new ArrayList<>(paths);
            both.addAll(next.paths);
            return List.copyOf(both);
        }

        /**
         * The lines it is driven along, each without the vertices that move it less than some ten
         * metres, as a map draws it. Null when there is none.
         */
        private @Nullable MultiLineStringGeometry drawn() {
            if (paths.isEmpty()) {
                return null;
            }
            LineString[] lighter = paths.stream().map(TripPlanner::lighter).toArray(LineString[]::new);
            return MultiLineStringGeometry.from(paths.getFirst().getFactory().createMultiLineString(lighter));
        }
    }
}
