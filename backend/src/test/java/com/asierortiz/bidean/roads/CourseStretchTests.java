package com.asierortiz.bidean.roads;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import com.asierortiz.bidean.history.KilometreIndex;
import com.asierortiz.bidean.history.KilometreLocation;
import com.asierortiz.bidean.history.NearestKilometre;
import com.asierortiz.bidean.shared.RoadCode;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Envelope;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.MultiLineString;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.PrecisionModel;

/**
 * A road that runs east along the 43rd parallel, its kilometre points a kilometre apart on it from
 * longitude -3: kilometre 10 is at {@link #lon lon(10)}. Its carriageways run some fifty metres to
 * either side, so that what is drawn through the kilometre points themselves can be told from them.
 */
class CourseStretchTests {

    static final GeometryFactory WGS84 = new GeometryFactory(new PrecisionModel(), 4326);
    static final RoadCode ROAD = RoadCode.valueOf("AP-8");

    /** A kilometre of longitude at this latitude, in degrees. */
    static final double KM = 1 / (111.195 * Math.cos(Math.toRadians(43)));

    static final double NORTH = 43.0005;
    static final double SOUTH = 42.9995;

    /** Kilometre points from 0 to 30. */
    final Kilometres kilometres = new Kilometres(0, 30);

    @Test
    void cutsBothCarriagewaysBetweenTheTwoKilometres() {
        MultiLineString course = course(carriageway(NORTH, 0, 5, 15, 25, 30), carriageway(SOUTH, 30, 15, 0));

        MultiLineString stretch = stretch(course, 10, 20).orElseThrow();

        assertThat(stretch.getNumGeometries()).isEqualTo(2);
        // Each from one kilometre to the other, in the way it is mapped, through what lies between.
        assertThat(kilometresOf(stretch.getGeometryN(0))).containsExactly(10.0, 15.0, 20.0);
        assertThat(kilometresOf(stretch.getGeometryN(1))).containsExactly(20.0, 15.0, 10.0);
        assertThat(stretch.getGeometryN(0).getCoordinates())
                .allSatisfy(at -> assertThat(at.y).isEqualTo(NORTH));
        assertThat(stretch.getGeometryN(1).getCoordinates())
                .allSatisfy(at -> assertThat(at.y).isEqualTo(SOUTH));
    }

    @Test
    void cutsAShortStretchOutOfOneLongPiece() {
        // A straight road keeps no vertex between its ends once it is made lighter.
        MultiLineString course = course(carriageway(NORTH, 0, 30));

        MultiLineString stretch = stretch(course, 12.4, 13.1).orElseThrow();

        assertThat(stretch.getNumGeometries()).isEqualTo(1);
        assertThat(kilometresOf(stretch.getGeometryN(0))).containsExactly(12.4, 13.1);
    }

    @Test
    void drawsAHoleInTheCourseThroughTheKilometrePoints() {
        // The map writes another road's code between kilometres 14 and 17.
        MultiLineString course = course(carriageway(NORTH, 0, 14), carriageway(NORTH, 17, 30));

        MultiLineString stretch = stretch(course, 10, 20).orElseThrow();

        assertThat(stretch.getNumGeometries()).isEqualTo(3);
        assertThat(kilometresOf(stretch.getGeometryN(0))).containsExactly(10.0, 14.0);
        assertThat(kilometresOf(stretch.getGeometryN(1))).containsExactly(17.0, 20.0);
        // On the line of the kilometre points, which is not either carriageway's.
        assertThat(kilometresOf(stretch.getGeometryN(2))).containsExactly(14.0, 15.0, 16.0, 17.0);
        assertThat(stretch.getGeometryN(2).getCoordinates())
                .allSatisfy(at -> assertThat(at.y).isEqualTo(43.0));
    }

    @Test
    void leavesAGapTooShortToBeAHoleAsItIs() {
        // A roundabout mapped without the road's code: a hundred metres of nothing.
        MultiLineString course = course(carriageway(NORTH, 0, 14.9), carriageway(NORTH, 15, 30));

        MultiLineString stretch = stretch(course, 10, 20).orElseThrow();

        assertThat(stretch.getNumGeometries()).isEqualTo(2);
        assertThat(kilometresOf(stretch.getGeometryN(0))).containsExactly(10.0, 14.9);
        assertThat(kilometresOf(stretch.getGeometryN(1))).containsExactly(15.0, 20.0);
    }

    @Test
    void stopsWhereTheKilometrePointsEnd() {
        // The course goes on for ten kilometres past the last kilometre point, at 20: every place of
        // them is nearest to that point, and none of them is at kilometre 20.
        Kilometres upTo20 = new Kilometres(0, 20);
        MultiLineString course = course(carriageway(NORTH, 0, 10, 20, 20.2, 25, 30));

        MultiLineString stretch = CourseStretch.of(course, ROAD, 10, 20, upTo20, new CourseStretch.Ends(0, 20))
                .orElseThrow();

        assertThat(stretch.getNumGeometries()).isEqualTo(1);
        // As far as the vertex two hundred metres on, which is by the last point still.
        Coordinate[] drawn = stretch.getGeometryN(0).getCoordinates();
        assertThat(drawn[0].x).isCloseTo(lon(10), within(1e-9));
        assertThat(drawn[drawn.length - 1].x).isCloseTo(lon(20.2), within(1e-9));
    }

    @Test
    void leavesOutAPieceThatLeapsAlongTheKilometres() {
        // South of the road its kilometre points come round again: a place there is at kilometre 15.
        Kilometres doublingBack = new Kilometres(0, 30) {
            @Override
            public Optional<NearestKilometre> kilometreAt(RoadCode road, Point point) {
                return point.getY() < 42.99
                        ? Optional.of(new NearestKilometre(15, 40))
                        : super.kilometreAt(road, point);
            }
        };
        // A piece of the course from kilometre 2 to a place there, two kilometres away: thirteen
        // kilometres of road it is not, and nothing of it is between kilometres 10 and 20.
        LineString leap = WGS84.createLineString(
                new Coordinate[] {new Coordinate(lon(2), NORTH), new Coordinate(lon(2.5), 42.98)});
        MultiLineString course = course(carriageway(NORTH, 0, 30), leap);

        MultiLineString stretch = CourseStretch.of(course, ROAD, 10, 20, doublingBack, new CourseStretch.Ends(0, 30))
                .orElseThrow();

        assertThat(stretch.getNumGeometries()).isEqualTo(1);
        assertThat(kilometresOf(stretch.getGeometryN(0))).containsExactly(10.0, 20.0);
    }

    @Test
    void isNoStretchWhenLessThanHalfOfItCanBeDrawn() {
        // The course ends at kilometre 12 and so do the kilometre points: two kilometres of ten.
        Kilometres upTo12 = new Kilometres(0, 12);
        MultiLineString course = course(carriageway(NORTH, 0, 12));

        assertThat(CourseStretch.of(course, ROAD, 10, 20, upTo12, new CourseStretch.Ends(0, 12)))
                .isEmpty();
        // Six of them are enough.
        assertThat(CourseStretch.of(course, ROAD, 6, 16, upTo12, new CourseStretch.Ends(0, 12)))
                .isPresent();
    }

    @Test
    void isNoStretchOfARoadWithoutKilometrePoints() {
        KilometreIndex none = new Kilometres(0, 30) {
            @Override
            public Optional<NearestKilometre> kilometreAt(RoadCode road, Point point) {
                return Optional.empty();
            }
        };

        assertThat(CourseStretch.of(course(carriageway(NORTH, 0, 30)), ROAD, 10, 20, none, null))
                .isEmpty();
    }

    private Optional<MultiLineString> stretch(MultiLineString course, double from, double to) {
        return CourseStretch.of(course, ROAD, from, to, kilometres, new CourseStretch.Ends(0, 30));
    }

    static double lon(double km) {
        return -3 + km * KM;
    }

    /** The kilometre each vertex of a line is at, to the hundred metres. */
    private static List<Double> kilometresOf(org.locationtech.jts.geom.Geometry line) {
        List<Double> kilometres = new ArrayList<>();
        for (Coordinate at : line.getCoordinates()) {
            kilometres.add(Math.round((at.x + 3) / KM * 10) / 10.0);
        }
        return kilometres;
    }

    private static LineString carriageway(double latitude, double... kilometres) {
        Coordinate[] vertices = new Coordinate[kilometres.length];
        for (int i = 0; i < kilometres.length; i++) {
            vertices[i] = new Coordinate(lon(kilometres[i]), latitude);
        }
        return WGS84.createLineString(vertices);
    }

    private static MultiLineString course(LineString... lines) {
        return WGS84.createMultiLineString(lines);
    }

    /** The kilometre points of the road, one a kilometre from the next on the 43rd parallel. */
    static class Kilometres implements KilometreIndex {

        private final int first;
        private final int last;

        Kilometres(int first, int last) {
            this.first = first;
            this.last = last;
        }

        @Override
        public Optional<Point> locate(RoadCode road, double km) {
            return km < first || km > last
                    ? Optional.empty()
                    : Optional.of(WGS84.createPoint(new Coordinate(lon(km), 43.0)));
        }

        @Override
        public Optional<NearestKilometre> kilometreAt(RoadCode road, Point point) {
            double km = Math.clamp((point.getX() + 3) / KM, first, last);
            double east = (point.getX() - lon(km)) * Math.cos(Math.toRadians(43)) * 111_195;
            double north = (point.getY() - 43.0) * 111_195;
            return Optional.of(new NearestKilometre(km, Math.hypot(east, north)));
        }

        @Override
        public Optional<LineString> trace(RoadCode road, double from, double to) {
            if (from < first || to > last) {
                return Optional.empty();
            }
            List<Double> through = new ArrayList<>(List.of(from, to));
            // The whole kilometres between the two, which a hair's breadth does not part from one of them.
            int beyond = (int) Math.ceil(to);
            for (int km = (int) Math.floor(from) + 1; km < beyond; km++) {
                if (km - from > 1e-6 && to - km > 1e-6) {
                    through.add((double) km);
                }
            }
            through.sort(Comparator.naturalOrder());
            return Optional.of(WGS84.createLineString(
                    through.stream().map(km -> new Coordinate(lon(km), 43.0)).toArray(Coordinate[]::new)));
        }

        @Override
        public Optional<Envelope> extent(RoadCode road) {
            return Optional.empty();
        }

        @Override
        public Optional<MultiLineString> outline(RoadCode road) {
            return Optional.empty();
        }

        @Override
        public List<KilometreLocation> points() {
            return List.of();
        }
    }
}
