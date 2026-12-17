package com.asierortiz.bidean.courses;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.PriorityQueue;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.MultiLineString;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.linearref.LengthIndexedLine;

/**
 * One road's course, as a set of stretches (its ways, merged where nothing else meets them), and how
 * their ends join: enough to go along the road from one point near it to another, across junctions
 * and from one carriageway to the other where they meet.
 */
final class RoadCourse {

    /**
     * How far from the road a point may be and still be on it: a kilometre point or a published end. Of
     * the kilometre index's points, 87 % lie within 25 m of their road's course, 94 % within 300 m; the
     * rest, up to kilometres away, are not where the road is.
     */
    static final double NEAR_METRES = 300;

    /**
     * Ends of stretches closer than this are one junction. Where a road crosses a roundabout or a junction
     * mapped without its code, or its carriageways part, its ways' ends lie some tens of metres apart.
     */
    static final double JOIN_METRES = 75;

    /**
     * How much longer than the straight line the way along the road may be before it is not believed:
     * a mountain road winds, but no road doubles back on itself for long.
     */
    static final double DETOUR_FACTOR = 2.5;

    static final double DETOUR_ALLOWANCE_METRES = 1000;

    private final MultiLineString course;
    private final List<LineString> stretches;
    private final List<LengthIndexedLine> indexed;
    private final double[] lengths;
    /** Junction of the start and of the end of each stretch. */
    private final int[] starts;

    private final int[] ends;
    private final int junctions;

    private RoadCourse(MultiLineString course) {
        this.course = course;
        this.stretches = new ArrayList<>();
        for (int i = 0; i < course.getNumGeometries(); i++) {
            if (course.getGeometryN(i) instanceof LineString line && line.getNumPoints() >= 2) {
                stretches.add(line);
            }
        }
        this.indexed = stretches.stream().map(LengthIndexedLine::new).toList();
        this.lengths = stretches.stream().mapToDouble(RoadCourse::metres).toArray();
        List<Coordinate> junctionAt = new ArrayList<>();
        this.starts = new int[stretches.size()];
        this.ends = new int[stretches.size()];
        for (int i = 0; i < stretches.size(); i++) {
            starts[i] = junction(junctionAt, stretches.get(i).getCoordinateN(0));
            ends[i] = junction(
                    junctionAt, stretches.get(i).getCoordinateN(stretches.get(i).getNumPoints() - 1));
        }
        this.junctions = junctionAt.size();
    }

    static RoadCourse of(MultiLineString course) {
        return new RoadCourse(course);
    }

    MultiLineString course() {
        return course;
    }

    /** The two ends of the stretches that lie farthest apart: the ends of the road, whatever its pieces. */
    Coordinate[] extremes() {
        if (stretches.isEmpty()) {
            return new Coordinate[0];
        }
        List<Coordinate> ends = new ArrayList<>();
        for (LineString stretch : stretches) {
            ends.add(stretch.getCoordinateN(0));
            ends.add(stretch.getCoordinateN(stretch.getNumPoints() - 1));
        }
        Coordinate[] farthest = {ends.getFirst(), ends.getFirst()};
        double best = -1;
        for (int i = 0; i < ends.size(); i++) {
            for (int j = i + 1; j < ends.size(); j++) {
                double distance = metres(ends.get(i), ends.get(j));
                if (distance > best) {
                    best = distance;
                    farthest = new Coordinate[] {ends.get(i), ends.get(j)};
                }
            }
        }
        return farthest;
    }

    /** The point of the road nearest to one near it; empty when it is not near the road. */
    Optional<Point> onto(Point point) {
        return locate(point.getCoordinate()).map(at -> point.getFactory().createPoint(at.position()));
    }

    /**
     * The road from one point near it to another, along its stretches; empty when either point is not
     * near the road, the stretches between them do not join, or the way along them is implausibly long.
     */
    Optional<LineString> between(Point from, Point to) {
        Optional<Location> start = locate(from.getCoordinate());
        Optional<Location> end = locate(to.getCoordinate());
        if (start.isEmpty() || end.isEmpty()) {
            return Optional.empty();
        }
        List<Coordinate> path = start.get().stretch() == end.get().stretch()
                ? along(start.get().stretch(), start.get().index(), end.get().index())
                : across(start.get(), end.get());
        if (path.size() < 2) {
            return Optional.empty();
        }
        double straight = metres(from.getCoordinate(), to.getCoordinate());
        double way = metres(path.toArray(Coordinate[]::new));
        if (way > straight * DETOUR_FACTOR + DETOUR_ALLOWANCE_METRES) {
            return Optional.empty();
        }
        GeometryFactory factory = from.getFactory();
        return Optional.of(factory.createLineString(path.toArray(Coordinate[]::new)));
    }

    /** Where on the road a point lies: on which stretch, how far along it (in degrees), and the point itself. */
    private record Location(int stretch, double index, Coordinate position) {}

    private Optional<Location> locate(Coordinate point) {
        Location nearest = null;
        double best = Double.POSITIVE_INFINITY;
        for (int i = 0; i < stretches.size(); i++) {
            double index = indexed.get(i).project(point);
            Coordinate on = indexed.get(i).extractPoint(index);
            double distance = metres(point, on);
            if (distance < best) {
                best = distance;
                nearest = new Location(i, index, on);
            }
        }
        return best <= NEAR_METRES ? Optional.ofNullable(nearest) : Optional.empty();
    }

    /** Part of one stretch, in the direction asked: backwards when {@code to} comes before {@code from}. */
    private List<Coordinate> along(int stretch, double from, double to) {
        return List.of(indexed.get(stretch).extractLine(from, to).getCoordinates());
    }

    /**
     * From a point on one stretch to a point on another, through the junctions between them: the
     * shortest way, found with Dijkstra's algorithm over the stretches' ends.
     */
    private List<Coordinate> across(Location start, Location end) {
        double[] distance = new double[junctions];
        Arrays.fill(distance, Double.POSITIVE_INFINITY);
        // How each junction was reached: by which stretch, from which junction.
        int[] viaStretch = new int[junctions];
        int[] viaJunction = new int[junctions];
        Arrays.fill(viaStretch, -1);
        Arrays.fill(viaJunction, -1);
        PriorityQueue<double[]> queue = new PriorityQueue<>((a, b) -> Double.compare(a[0], b[0]));

        int first = start.stretch();
        double toStart = metres(along(first, start.index(), 0).toArray(Coordinate[]::new));
        double toEnd = lengths[first] - toStart;
        relax(distance, queue, starts[first], toStart);
        relax(distance, queue, ends[first], toEnd);

        Map<Integer, List<Integer>> stretchesAt = new HashMap<>();
        for (int i = 0; i < stretches.size(); i++) {
            stretchesAt.computeIfAbsent(starts[i], key -> new ArrayList<>()).add(i);
            stretchesAt.computeIfAbsent(ends[i], key -> new ArrayList<>()).add(i);
        }
        while (!queue.isEmpty()) {
            double[] next = queue.poll();
            int junction = (int) next[1];
            if (next[0] > distance[junction]) {
                continue;
            }
            for (int stretch : stretchesAt.getOrDefault(junction, List.of())) {
                if (stretch == first) {
                    continue;
                }
                int other = starts[stretch] == junction ? ends[stretch] : starts[stretch];
                double reached = distance[junction] + lengths[stretch];
                if (reached < distance[other]) {
                    distance[other] = reached;
                    viaStretch[other] = stretch;
                    viaJunction[other] = junction;
                    queue.add(new double[] {reached, other});
                }
            }
        }

        int last = end.stretch();
        double fromStart = metres(along(last, 0, end.index()).toArray(Coordinate[]::new));
        double viaStartTotal = distance[starts[last]] + fromStart;
        double viaEndTotal = distance[ends[last]] + (lengths[last] - fromStart);
        if (Double.isInfinite(viaStartTotal) && Double.isInfinite(viaEndTotal)) {
            return List.of();
        }
        boolean enterAtStart = viaStartTotal <= viaEndTotal;
        int entry = enterAtStart ? starts[last] : ends[last];

        // Back from the entry junction to the first stretch, then forwards.
        List<List<Coordinate>> middle = new ArrayList<>();
        int junction = entry;
        while (viaStretch[junction] >= 0) {
            int stretch = viaStretch[junction];
            int from = viaJunction[junction];
            List<Coordinate> line = List.of(stretches.get(stretch).getCoordinates());
            middle.addFirst(starts[stretch] == from ? line : line.reversed());
            junction = from;
        }
        // The junction the first stretch was left by.
        double leaveTowardsStart =
                starts[first] == junction ? 0 : indexed.get(first).getEndIndex();

        List<Coordinate> path = new ArrayList<>(along(first, start.index(), leaveTowardsStart));
        middle.forEach(line -> append(path, line));
        append(path, along(last, enterAtStart ? 0 : indexed.get(last).getEndIndex(), end.index()));
        return path;
    }

    private static void relax(double[] distance, PriorityQueue<double[]> queue, int junction, double reached) {
        if (reached < distance[junction]) {
            distance[junction] = reached;
            queue.add(new double[] {reached, junction});
        }
    }

    private static void append(List<Coordinate> path, List<Coordinate> line) {
        for (Coordinate coordinate : line) {
            if (path.isEmpty() || !path.getLast().equals2D(coordinate)) {
                path.add(coordinate);
            }
        }
    }

    private static int junction(List<Coordinate> junctions, Coordinate at) {
        for (int i = 0; i < junctions.size(); i++) {
            if (metres(junctions.get(i), at) <= JOIN_METRES) {
                return i;
            }
        }
        junctions.add(at);
        return junctions.size() - 1;
    }

    private static double metres(LineString line) {
        return metres(line.getCoordinates());
    }

    static double metres(Coordinate... coordinates) {
        double total = 0;
        for (int i = 1; i < coordinates.length; i++) {
            total += metres(coordinates[i - 1], coordinates[i]);
        }
        return total;
    }

    /** By the great circle, on the mean Earth. */
    static double metres(Coordinate a, @Nullable Coordinate b) {
        if (b == null) {
            return Double.POSITIVE_INFINITY;
        }
        double radians = Math.PI / 180;
        double dLat = (b.y - a.y) * radians;
        double dLon = (b.x - a.x) * radians;
        double h = Math.pow(Math.sin(dLat / 2), 2)
                + Math.cos(a.y * radians) * Math.cos(b.y * radians) * Math.pow(Math.sin(dLon / 2), 2);
        return 2 * 6_371_008.8 * Math.asin(Math.min(1, Math.sqrt(h)));
    }
}
