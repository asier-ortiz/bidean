package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.shared.TravelDirection;
import java.util.Map;
import java.util.NavigableMap;
import java.util.Optional;
import org.locationtech.jts.geom.Coordinate;

/**
 * A road as its known kilometre points, to tell which way along it a place lies. Pure logic, so that
 * every rule is unit-tested without a database.
 *
 * <p>A place by the road, such as a town it runs through, lies at the kilometre the road passes
 * closest to it: heading there is going up or down from the incident. A place far off, such as Madrid
 * seen from the A-1, lies beyond whichever end of the road is nearer to it, wherever the road bends
 * on the way. When neither says clearly (the place is at the incident itself, or as far from both
 * ends), the direction stays unknown, so that the incident concerns both ways.
 */
final class RoadLine {

    /** A place this close to the road is on it. */
    static final double ON_ROAD_METRES = 5_000;

    /** A place on the road closer than this to the incident's stretch is no way to tell a direction. */
    static final double TOO_CLOSE_KM = 2;

    /** Kilometre points further apart than this are not joined, as in the kilometre index. */
    static final double MAX_GAP_KM = 5;

    /** For a place far off, how much nearer to one end it must be, as a share of the road's length. */
    static final double NEARER_END = 0.25;

    /** A shorter line says nothing about a direction. */
    static final double MIN_LENGTH_METRES = 500;

    private final double[] km;
    private final Coordinate[] at;

    private RoadLine(double[] km, Coordinate[] at) {
        this.km = km;
        this.at = at;
    }

    /** The line through these points in kilometre order; empty with fewer than two or when too short. */
    static Optional<RoadLine> of(NavigableMap<Double, Coordinate> points) {
        if (points.size() < 2) {
            return Optional.empty();
        }
        double[] km = new double[points.size()];
        Coordinate[] at = new Coordinate[points.size()];
        int i = 0;
        for (Map.Entry<Double, Coordinate> point : points.entrySet()) {
            km[i] = point.getKey();
            at[i++] = point.getValue();
        }
        if (metres(at[0], at[at.length - 1]) < MIN_LENGTH_METRES) {
            return Optional.empty();
        }
        return Optional.of(new RoadLine(km, at));
    }

    /**
     * Which way along the road leads from the stretch between two kilometre points towards a place.
     *
     * @param from kilometre point, or one end of the stretch
     * @param to the other end, or the same kilometre for a single point
     */
    TravelDirection towards(Coordinate place, double from, double to) {
        double low = Math.min(from, to);
        double high = Math.max(from, to);
        double[] nearest = nearest(place);
        if (nearest[0] <= ON_ROAD_METRES) {
            double placeKm = nearest[1];
            if (placeKm > high + TOO_CLOSE_KM) {
                return TravelDirection.INCREASING;
            }
            if (placeKm < low - TOO_CLOSE_KM) {
                return TravelDirection.DECREASING;
            }
            return TravelDirection.UNKNOWN;
        }
        double toFirst = metres(place, at[0]);
        double toLast = metres(place, at[at.length - 1]);
        if (Math.abs(toFirst - toLast) < NEARER_END * metres(at[0], at[at.length - 1])) {
            return TravelDirection.UNKNOWN;
        }
        return toLast < toFirst ? TravelDirection.INCREASING : TravelDirection.DECREASING;
    }

    /** Distance in metres from the place to the road, and the kilometre where the road passes closest. */
    private double[] nearest(Coordinate place) {
        double cos = Math.cos(Math.toRadians(place.y));
        double bestMetres = Double.MAX_VALUE;
        double bestKm = km[0];
        for (int i = 0; i < at.length; i++) {
            double x = x(at[i], place, cos);
            double y = y(at[i], place);
            double distance = Math.hypot(x, y);
            if (distance < bestMetres) {
                bestMetres = distance;
                bestKm = km[i];
            }
            if (i + 1 == at.length || km[i + 1] - km[i] > MAX_GAP_KM) {
                continue;
            }
            double dx = x(at[i + 1], place, cos) - x;
            double dy = y(at[i + 1], place) - y;
            double squared = dx * dx + dy * dy;
            if (squared == 0) {
                continue;
            }
            double along = Math.max(0, Math.min(1, -(x * dx + y * dy) / squared));
            double onSegment = Math.hypot(x + along * dx, y + along * dy);
            if (onSegment < bestMetres) {
                bestMetres = onSegment;
                bestKm = km[i] + along * (km[i + 1] - km[i]);
            }
        }
        return new double[] {bestMetres, bestKm};
    }

    /** Metres east of the place, on a flat map around it: precise enough to compare distances. */
    private static double x(Coordinate point, Coordinate place, double cos) {
        return (point.x - place.x) * 111_320 * cos;
    }

    /** Metres north of the place. */
    private static double y(Coordinate point, Coordinate place) {
        return (point.y - place.y) * 110_540;
    }

    private static double metres(Coordinate a, Coordinate b) {
        double cos = Math.cos(Math.toRadians((a.y + b.y) / 2));
        return Math.hypot((a.x - b.x) * 111_320 * cos, (a.y - b.y) * 110_540);
    }
}
