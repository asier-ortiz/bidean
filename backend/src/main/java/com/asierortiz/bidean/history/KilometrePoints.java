package com.asierortiz.bidean.history;

import com.asierortiz.bidean.shared.RoadCode;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.NavigableMap;
import java.util.Optional;
import java.util.TreeMap;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Envelope;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.MultiLineString;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.PrecisionModel;

/**
 * The index held in memory: a few thousand points, looked up for every incident shown. Pure logic, so
 * interpolation and gaps are unit-tested without a database.
 */
final class KilometrePoints implements KilometreIndex {

    /** Kilometre points further apart than this are not joined: the road may bend anywhere in between. */
    static final int MAX_GAP_KM = 5;

    /** Without a neighbour on each side, a position is only given this close to a known point. */
    static final double MAX_EXTRAPOLATION_KM = 1.5;

    /** Of latitude, on the mean Earth. */
    private static final double METRES_PER_DEGREE = 111_195;

    private static final GeometryFactory WGS84 = new GeometryFactory(new PrecisionModel(), 4326);

    private final Map<RoadCode, NavigableMap<Integer, Coordinate>> roads;

    KilometrePoints(Map<RoadCode, NavigableMap<Integer, Coordinate>> roads) {
        this.roads = roads;
    }

    static KilometrePoints empty() {
        return new KilometrePoints(Map.of());
    }

    int size() {
        return roads.values().stream().mapToInt(Map::size).sum();
    }

    @Override
    public Optional<Point> locate(RoadCode road, double km) {
        return coordinate(road, km).map(WGS84::createPoint);
    }

    @Override
    public Optional<NearestKilometre> kilometreAt(RoadCode road, Point point) {
        NavigableMap<Integer, Coordinate> points = roads.get(road);
        if (points == null || points.isEmpty()) {
            return Optional.empty();
        }
        Coordinate here = point.getCoordinate();
        double nearest = Double.POSITIVE_INFINITY;
        double km = Double.NaN;
        Map.Entry<Integer, Coordinate> previous = null;
        for (Map.Entry<Integer, Coordinate> known : points.entrySet()) {
            // On the line from the kilometre before, when the two are near enough to be joined; else
            // at this kilometre itself.
            Map.Entry<Integer, Coordinate> from = known;
            double along = 0;
            if (previous != null && known.getKey() - previous.getKey() <= MAX_GAP_KM) {
                from = previous;
                along = alongTheLine(from.getValue(), known.getValue(), here);
            }
            Coordinate a = from.getValue();
            Coordinate b = known.getValue();
            double metres = metres(here, new Coordinate(a.x + (b.x - a.x) * along, a.y + (b.y - a.y) * along));
            if (metres < nearest) {
                nearest = metres;
                km = from.getKey() + along * (known.getKey() - from.getKey());
            }
            previous = known;
        }
        return Optional.of(new NearestKilometre(km, nearest));
    }

    @Override
    public Optional<LineString> trace(RoadCode road, double from, double to) {
        double low = Math.min(from, to);
        double high = Math.max(from, to);
        NavigableMap<Integer, Coordinate> points = roads.get(road);
        if (points == null || high - low < 0.1) {
            return Optional.empty();
        }
        Optional<Coordinate> start = coordinate(road, low);
        Optional<Coordinate> end = coordinate(road, high);
        if (start.isEmpty() || end.isEmpty()) {
            return Optional.empty();
        }
        List<Coordinate> line = new ArrayList<>();
        line.add(start.get());
        double previous = low;
        for (Map.Entry<Integer, Coordinate> point : points.subMap(
                        (int) Math.floor(low), false, (int) Math.ceil(high), false)
                .entrySet()) {
            if (point.getKey() <= low || point.getKey() >= high) {
                continue;
            }
            if (point.getKey() - previous > MAX_GAP_KM) {
                return Optional.empty();
            }
            line.add(point.getValue());
            previous = point.getKey();
        }
        if (high - previous > MAX_GAP_KM) {
            return Optional.empty();
        }
        line.add(end.get());
        return Optional.of(WGS84.createLineString(line.toArray(Coordinate[]::new)));
    }

    @Override
    public Optional<Envelope> extent(RoadCode road) {
        NavigableMap<Integer, Coordinate> points = roads.get(road);
        if (points == null || points.isEmpty()) {
            return Optional.empty();
        }
        Envelope extent = new Envelope();
        points.values().forEach(extent::expandToInclude);
        return Optional.of(extent);
    }

    @Override
    public Optional<MultiLineString> outline(RoadCode road) {
        NavigableMap<Integer, Coordinate> points = roads.get(road);
        if (points == null) {
            return Optional.empty();
        }
        List<LineString> lines = new ArrayList<>();
        List<Coordinate> line = new ArrayList<>();
        Integer previous = null;
        for (Map.Entry<Integer, Coordinate> point : points.entrySet()) {
            if (previous != null && point.getKey() - previous > MAX_GAP_KM) {
                addLine(lines, line);
                line = new ArrayList<>();
            }
            line.add(point.getValue());
            previous = point.getKey();
        }
        addLine(lines, line);
        return lines.isEmpty()
                ? Optional.empty()
                : Optional.of(WGS84.createMultiLineString(lines.toArray(LineString[]::new)));
    }

    @Override
    public List<KilometreLocation> points() {
        return roads.entrySet().stream()
                .sorted(Map.Entry.comparingByKey())
                .flatMap(road -> road.getValue().entrySet().stream()
                        .map(point -> new KilometreLocation(
                                road.getKey(), point.getKey(), point.getValue().x, point.getValue().y)))
                .toList();
    }

    private static void addLine(List<LineString> lines, List<Coordinate> line) {
        if (line.size() >= 2) {
            lines.add(WGS84.createLineString(line.toArray(Coordinate[]::new)));
        }
    }

    private Optional<Coordinate> coordinate(RoadCode road, double km) {
        NavigableMap<Integer, Coordinate> points = roads.get(road);
        if (points == null) {
            return Optional.empty();
        }
        Map.Entry<Integer, Coordinate> below = points.floorEntry((int) Math.floor(km));
        Map.Entry<Integer, Coordinate> above = points.ceilingEntry((int) Math.ceil(km));
        if (below != null && above != null && above.getKey() - below.getKey() <= MAX_GAP_KM) {
            if (above.getKey().equals(below.getKey())) {
                return Optional.of(below.getValue());
            }
            double ratio = (km - below.getKey()) / (above.getKey() - below.getKey());
            Coordinate a = below.getValue();
            Coordinate b = above.getValue();
            return Optional.of(new Coordinate(a.x + (b.x - a.x) * ratio, a.y + (b.y - a.y) * ratio));
        }
        Map.Entry<Integer, Coordinate> nearest = below == null
                ? above
                : above == null ? below : km - below.getKey() <= above.getKey() - km ? below : above;
        if (nearest != null && Math.abs(nearest.getKey() - km) <= MAX_EXTRAPOLATION_KM) {
            return Optional.of(nearest.getValue());
        }
        return Optional.empty();
    }

    /**
     * How far along the line from one point to another lies its point nearest to a third: 0 at the
     * first, 1 at the second. On flat ground, which is near enough over a few kilometres.
     */
    private static double alongTheLine(Coordinate a, Coordinate b, Coordinate point) {
        double east = Math.cos(Math.toRadians(point.y));
        double x = (b.x - a.x) * east;
        double y = b.y - a.y;
        double length = x * x + y * y;
        if (length == 0) {
            return 0;
        }
        double along = ((point.x - a.x) * east * x + (point.y - a.y) * y) / length;
        return Math.max(0, Math.min(1, along));
    }

    /** Between two points a few kilometres apart at most, on flat ground. */
    private static double metres(Coordinate a, Coordinate b) {
        double x = (b.x - a.x) * Math.cos(Math.toRadians(a.y));
        double y = b.y - a.y;
        return Math.sqrt(x * x + y * y) * METRES_PER_DEGREE;
    }

    static Builder builder() {
        return new Builder();
    }

    static final class Builder {

        private final Map<RoadCode, NavigableMap<Integer, Coordinate>> roads = new java.util.HashMap<>();

        Builder add(RoadCode road, int km, double longitude, double latitude) {
            roads.computeIfAbsent(road, any -> new TreeMap<>()).put(km, new Coordinate(longitude, latitude));
            return this;
        }

        KilometrePoints build() {
            return new KilometrePoints(Map.copyOf(roads));
        }
    }
}
