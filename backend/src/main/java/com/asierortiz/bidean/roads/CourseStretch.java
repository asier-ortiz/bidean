package com.asierortiz.bidean.roads;

import com.asierortiz.bidean.history.KilometreIndex;
import com.asierortiz.bidean.history.NearestKilometre;
import com.asierortiz.bidean.shared.RoadCode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.MultiLineString;

/**
 * The stretch of a road between two of its kilometre points, cut out of its course: what a visitor
 * follows of a road they drive part of, for a map to draw that and not the whole road.
 *
 * <p>A drive's stretch is told by the kilometres nearest to where it joins the road and leaves it,
 * on the line through the road's kilometre points. This is the same reckoning the other way round:
 * the part of the course whose kilometre, so told, lies between the two. Both carriageways come of
 * it, as the road whole is drawn, and no way along the road has to be found from one end to the
 * other, which fails on a motorway whose carriageways the map never joins.
 *
 * <p>The map does not hold every road whole under its code: the AP-8's is missing between its
 * kilometres 101 and 103, where the map writes A-8, and the BI-2235's for ten kilometres on end.
 * Such a hole is drawn through the kilometre points themselves, as an incident there is.
 */
final class CourseStretch {

    /**
     * How far from the line through a road's kilometre points its course may run and still be told by
     * them, in metres: between two points a kilometre apart no road strays further.
     */
    static final double TOLD_WITHIN_METRES = 500;

    /**
     * Past the first or the last kilometre point every place is nearest to that point: the course is
     * at that kilometre only this close to it, in metres, and beyond it the road goes on untold.
     */
    static final double AT_AN_END_WITHIN_METRES = 300;

    /**
     * How many times its own length a piece of the course may be in kilometres, and what it may be
     * besides: more than that is a leap to another part of the line, not a piece of road.
     */
    static final double LEAP_FACTOR = 3;

    static final double LEAP_ALLOWANCE_KM = 0.5;

    /** A hole in what the course holds of a stretch is drawn through the kilometre points from this length, in kilometres. */
    static final double HOLE_KM = 0.3;

    /** Of the kilometres of a stretch, the share that has to be drawn for the line to stand for it. */
    static final double ENOUGH = 0.5;

    private CourseStretch() {}

    /**
     * The first and the last kilometre point known of a road.
     *
     * @param first the lowest
     * @param last the highest
     */
    record Ends(int first, int last) {}

    /**
     * @param course the road's course, as it is to be drawn
     * @param from the lower kilometre point
     * @param to the higher one
     * @param ends the road's first and last kilometre points; null when not known
     * @return the stretch, in as many lines as the course and its holes make of it; empty when less
     *     than {@link #ENOUGH} of it can be drawn
     */
    static Optional<MultiLineString> of(
            MultiLineString course,
            RoadCode road,
            double from,
            double to,
            KilometreIndex kilometres,
            @Nullable Ends ends) {
        GeometryFactory factory = course.getFactory();
        List<LineString> lines = new ArrayList<>();
        List<double[]> held = new ArrayList<>();
        for (int n = 0; n < course.getNumGeometries(); n++) {
            Coordinate[] vertices = course.getGeometryN(n).getCoordinates();
            NearestKilometre[] at = new NearestKilometre[vertices.length];
            for (int i = 0; i < vertices.length; i++) {
                Optional<NearestKilometre> nearest = kilometres.kilometreAt(road, factory.createPoint(vertices[i]));
                if (nearest.isEmpty()) {
                    // No kilometre point of the road is known: nothing tells one part of it from another.
                    return Optional.empty();
                }
                at[i] = nearest.get();
            }
            List<Coordinate> run = new ArrayList<>();
            for (int i = 1; i < vertices.length; i++) {
                NearestKilometre a = at[i - 1];
                NearestKilometre b = at[i];
                double low = Math.min(a.km(), b.km());
                double high = Math.max(a.km(), b.km());
                double pieceKm = metres(vertices[i - 1], vertices[i]) / 1000;
                boolean told = told(a, ends)
                        && told(b, ends)
                        && high - low <= pieceKm * LEAP_FACTOR + LEAP_ALLOWANCE_KM
                        && high >= from
                        && low <= to;
                // Where along the piece the stretch begins and ends: its kilometres go evenly along it.
                double start = 0;
                double end = 1;
                if (told && high > low) {
                    double one = (Math.clamp(from, low, high) - a.km()) / (b.km() - a.km());
                    double other = (Math.clamp(to, low, high) - a.km()) / (b.km() - a.km());
                    start = Math.min(one, other);
                    end = Math.max(one, other);
                }
                if (!told || (high > low && end <= start)) {
                    close(run, lines, factory);
                    continue;
                }
                if (start > 0) {
                    close(run, lines, factory);
                }
                if (run.isEmpty()) {
                    run.add(between(vertices[i - 1], vertices[i], start));
                }
                run.add(between(vertices[i - 1], vertices[i], end));
                held.add(new double[] {Math.max(low, from), Math.min(high, to)});
                if (end < 1) {
                    close(run, lines, factory);
                }
            }
            close(run, lines, factory);
        }

        // What the course holds of the stretch, kilometre by kilometre, and the holes it leaves.
        held.sort(Comparator.comparingDouble(piece -> piece[0]));
        double drawn = 0;
        double reached = from;
        List<double[]> holes = new ArrayList<>();
        for (double[] piece : held) {
            if (piece[0] - reached >= HOLE_KM) {
                holes.add(new double[] {reached, piece[0]});
            }
            if (piece[1] > reached) {
                drawn += piece[1] - Math.max(piece[0], reached);
                reached = piece[1];
            }
        }
        if (to - reached >= HOLE_KM) {
            holes.add(new double[] {reached, to});
        }
        for (double[] hole : holes) {
            Optional<LineString> through = kilometres.trace(road, hole[0], hole[1]);
            if (through.isPresent()) {
                lines.add(factory.createLineString(through.get().getCoordinates()));
                drawn += hole[1] - hole[0];
            }
        }
        if (lines.isEmpty() || drawn < (to - from) * ENOUGH) {
            return Optional.empty();
        }
        return Optional.of(factory.createMultiLineString(lines.toArray(LineString[]::new)));
    }

    /** Whether the kilometre a place of the course is given is one to go by. */
    private static boolean told(NearestKilometre at, @Nullable Ends ends) {
        if (at.metres() > TOLD_WITHIN_METRES) {
            return false;
        }
        boolean atAnEnd = ends != null && (at.km() <= ends.first() || at.km() >= ends.last());
        return !atAnEnd || at.metres() <= AT_AN_END_WITHIN_METRES;
    }

    private static void close(List<Coordinate> run, List<LineString> lines, GeometryFactory factory) {
        if (run.size() >= 2) {
            lines.add(factory.createLineString(run.toArray(Coordinate[]::new)));
        }
        run.clear();
    }

    private static Coordinate between(Coordinate a, Coordinate b, double share) {
        return new Coordinate(a.x + (b.x - a.x) * share, a.y + (b.y - a.y) * share);
    }

    /** Between two places a few kilometres apart at most, on flat ground. */
    private static double metres(Coordinate a, Coordinate b) {
        double x = (b.x - a.x) * Math.cos(Math.toRadians(a.y));
        double y = b.y - a.y;
        return Math.sqrt(x * x + y * y) * 111_195;
    }
}
