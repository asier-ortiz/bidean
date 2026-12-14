package com.asierortiz.bidean.incidents;

import static com.asierortiz.bidean.shared.TravelDirection.DECREASING;
import static com.asierortiz.bidean.shared.TravelDirection.INCREASING;
import static com.asierortiz.bidean.shared.TravelDirection.UNKNOWN;
import static org.assertj.core.api.Assertions.assertThat;

import java.util.NavigableMap;
import java.util.TreeMap;
import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.Coordinate;

/** The rules that tell which way a destination lies, on simplified real roads. */
class RoadLineTests {

    /** The AP-8 from Behobia (km 0) to Bilbao (km 103), by some of its kilometre points. */
    static final RoadLine AP8 = line(
            km(0, -1.753, 43.340),
            km(3, -1.787, 43.333),
            km(6, -1.821, 43.324),
            km(20, -1.970, 43.311),
            km(26, -2.025, 43.287),
            km(39, -2.170, 43.278),
            km(54, -2.320, 43.283),
            km(68, -2.420, 43.207),
            km(72, -2.468, 43.190),
            km(79, -2.535, 43.171),
            km(94, -2.699, 43.203),
            km(103, -2.793, 43.233));

    static final Coordinate IRUN = new Coordinate(-1.790, 43.338);
    static final Coordinate EIBAR = new Coordinate(-2.471, 43.184);
    static final Coordinate MUSKIZ = new Coordinate(-3.110, 43.320);
    static final Coordinate MADRID = new Coordinate(-3.704, 40.417);

    @Test
    void headsForATownOnTheRoadByTheKilometreItLiesAt() {
        assertThat(AP8.towards(IRUN, 11, 13)).isEqualTo(DECREASING);
        assertThat(AP8.towards(EIBAR, 11, 13)).isEqualTo(INCREASING);
        assertThat(AP8.towards(EIBAR, 94, 94)).isEqualTo(DECREASING);
    }

    @Test
    void headsForAPlaceFarOffByTheNearerEnd() {
        // Muskiz is past the end of the AP-8, some 25 km on along the A-8.
        assertThat(AP8.towards(MUSKIZ, 11, 13)).isEqualTo(INCREASING);
        assertThat(AP8.towards(MADRID, 11, 13)).isEqualTo(INCREASING);
    }

    @Test
    void cannotTellWhenThePlaceIsAtTheIncident() {
        assertThat(AP8.towards(EIBAR, 72, 75)).isEqualTo(UNKNOWN);
        assertThat(AP8.towards(IRUN, 3, 3)).isEqualTo(UNKNOWN);
    }

    @Test
    void cannotTellWhenAPlaceFarOffIsAsFarFromBothEnds() {
        RoadLine eastWest = line(km(0, -2.80, 43.00), km(20, -2.55, 43.00));
        Coordinate dueSouth = new Coordinate(-2.675, 42.20);

        assertThat(eastWest.towards(dueSouth, 10, 10)).isEqualTo(UNKNOWN);
    }

    @Test
    void needsTwoPointsSomeDistanceApart() {
        NavigableMap<Double, Coordinate> one = new TreeMap<>();
        one.put(5.0, new Coordinate(-2.0, 43.0));
        assertThat(RoadLine.of(one)).isEmpty();
        one.put(5.1, new Coordinate(-2.0001, 43.0001));
        assertThat(RoadLine.of(one)).isEmpty();
    }

    record Point(double km, Coordinate at) {}

    static Point km(double km, double longitude, double latitude) {
        return new Point(km, new Coordinate(longitude, latitude));
    }

    static RoadLine line(Point... points) {
        NavigableMap<Double, Coordinate> line = new TreeMap<>();
        for (Point point : points) {
            line.put(point.km(), point.at());
        }
        return RoadLine.of(line).orElseThrow();
    }
}
