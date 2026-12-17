package com.asierortiz.bidean.courses;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.PrecisionModel;

/**
 * Around 43° N a thousandth of a degree is about 81 m of longitude and 111 m of latitude. The road here
 * runs east from -2.900 to -2.880 in two stretches that meet at -2.890, with a branch north from there,
 * and a carriageway apart to the south.
 */
class RoadCourseTests {

    static final GeometryFactory WGS84 = new GeometryFactory(new PrecisionModel(), 4326);

    final RoadCourse course = RoadCourse.of(WGS84.createMultiLineString(new LineString[] {
        line(-2.900, 43.000, -2.895, 43.001, -2.890, 43.000),
        line(-2.890, 43.000, -2.885, 43.001, -2.880, 43.000),
        line(-2.890, 43.000, -2.890, 43.010),
        line(-2.900, 42.990, -2.880, 42.990)
    }));

    @Test
    void followsOneStretchBetweenTwoPointsOnIt() {
        LineString along =
                course.between(point(-2.899, 43.0002), point(-2.891, 43.0002)).orElseThrow();

        // Through the bend at -2.895, not straight.
        assertThat(along.getCoordinates()).extracting(c -> c.x).contains(-2.895);
        assertThat(along.getCoordinateN(0).x).isCloseTo(-2.899, within(1e-4));
        assertThat(along.getCoordinateN(along.getNumPoints() - 1).x).isCloseTo(-2.891, within(1e-4));
    }

    @Test
    void goesFromOneStretchToTheNextInEitherDirection() {
        LineString east =
                course.between(point(-2.898, 43.0004), point(-2.882, 43.0004)).orElseThrow();
        LineString west =
                course.between(point(-2.882, 43.0004), point(-2.898, 43.0004)).orElseThrow();

        assertThat(east.getCoordinates()).extracting(c -> c.x).contains(-2.895, -2.890, -2.885);
        assertThat(east.getCoordinateN(0).x).isLessThan(east.getCoordinateN(east.getNumPoints() - 1).x);
        assertThat(west.getCoordinateN(0).x).isGreaterThan(west.getCoordinateN(west.getNumPoints() - 1).x);
        // Not up the branch and back.
        assertThat(east.getCoordinates()).extracting(c -> c.y).allMatch(y -> y < 43.002);
    }

    @Test
    void turnsAtAJunctionOntoABranch() {
        LineString along =
                course.between(point(-2.898, 43.0004), point(-2.890, 43.008)).orElseThrow();

        assertThat(along.getCoordinates()).extracting(c -> c.x).contains(-2.895, -2.890);
        assertThat(along.getCoordinateN(along.getNumPoints() - 1).y).isCloseTo(43.008, within(1e-4));
    }

    @Test
    void joinsNothingThatIsNotOnTheRoadOrNotJoined() {
        // 400 m north of the road.
        assertThat(course.between(point(-2.898, 43.0040), point(-2.882, 43.0004)))
                .isEmpty();
        // The carriageway apart shares no junction with the rest.
        assertThat(course.between(point(-2.898, 42.9900), point(-2.882, 43.0004)))
                .isEmpty();
    }

    @Test
    void putsAPointNearTheRoadOnIt() {
        Point on = course.onto(point(-2.8875, 43.0010)).orElseThrow();

        assertThat(on.getY()).isCloseTo(43.0005, within(2e-4));
        // Some 470 m from the road and from its branch.
        assertThat(course.onto(point(-2.884, 43.0050))).isEmpty();
    }

    @Test
    void findsTheEndsOfTheRoadWhateverItsPieces() {
        RoadCourse road = RoadCourse.of(WGS84.createMultiLineString(new LineString[] {
            line(-2.880, 43.000, -2.860, 43.005),
            line(-2.900, 43.000, -2.880, 43.000),
            line(-2.880, 43.000, -2.880, 43.004)
        }));

        assertThat(road.extremes())
                .extracting(c -> c.x + "," + c.y)
                .containsExactlyInAnyOrder("-2.9,43.0", "-2.86,43.005");
    }

    static Point point(double lon, double lat) {
        return WGS84.createPoint(new Coordinate(lon, lat));
    }

    static LineString line(double... lonLat) {
        Coordinate[] coordinates = new Coordinate[lonLat.length / 2];
        for (int i = 0; i < coordinates.length; i++) {
            coordinates[i] = new Coordinate(lonLat[2 * i], lonLat[2 * i + 1]);
        }
        return WGS84.createLineString(coordinates);
    }
}
