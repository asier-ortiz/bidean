package com.asierortiz.bidean.trips;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.assertj.core.api.Assertions.within;

import com.asierortiz.bidean.feeds.FeedRoute;
import com.asierortiz.bidean.history.KilometreIndex;
import com.asierortiz.bidean.history.KilometreLocation;
import com.asierortiz.bidean.history.NearestKilometre;
import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.shared.TravelDirection;
import com.asierortiz.bidean.trips.Trip.OtherRoad;
import com.asierortiz.bidean.trips.Trip.TripRoute;
import com.asierortiz.bidean.trips.Trip.TripStretch;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Envelope;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.MultiLineString;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.PrecisionModel;

/** A drive told by the roads Bidean knows, with their kilometres and the way they are driven. */
class TripPlannerTests {

    static final RoadCode N622 = RoadCode.valueOf("N-622");
    static final RoadCode AP68 = RoadCode.valueOf("AP-68");
    static final RoadCode A624 = RoadCode.valueOf("A-624");
    static final RoadCode A3600 = RoadCode.valueOf("A-3600");
    static final RoadCode A8 = RoadCode.valueOf("A-8");
    static final RoadCode AP8 = RoadCode.valueOf("AP-8");
    static final RoadCode AP1 = RoadCode.valueOf("AP-1");
    static final RoadCode BI2235 = RoadCode.valueOf("BI-2235");
    static final RoadCode BI3215 = RoadCode.valueOf("BI-3215");

    static final Set<RoadCode> KNOWN = Set.of(N622, AP68, A624);

    /** The meridian every drive here goes along. */
    static final double ROAD = -2.7;

    /**
     * Roads along that meridian, known from end to end: the N-622 and the A-624 count their
     * kilometres northwards from latitude 42.80, the AP-68 southwards from 43.40.
     */
    static final KilometreIndex KILOMETRES = new Lines(Map.of(
            N622, Line.northwards(ROAD, 42.80, 44.00, 0),
            A624, Line.northwards(ROAD, 42.80, 44.00, 0),
            AP68, Line.southwards(ROAD, 42.00, 43.40, 0)));

    @Test
    void tellsEachRoadOnceWithItsKilometresAndTheWayItIsDriven() {
        Drive drive = new Drive(42.85)
                .along(900) // the streets of the town it leaves
                .along(19_800, N622)
                .along(900) // a slip road
                .along(6_000, AP68)
                .along(1_100)
                .along(8_800, A624)
                .along(100) // a roundabout
                .along(1_000, A624)
                .along(300);

        TripRoute route = TripPlanner.plan(drive.route(), KNOWN, KILOMETRES, Map.of());

        assertThat(route.km()).isEqualTo(38.9);
        assertThat(route.minutes()).isEqualTo(39);
        assertThat(route.tolls()).isFalse();
        // The two parts of the A-624 are one stretch: nothing but a roundabout lies between them.
        assertThat(told(route))
                .containsExactly(
                        new TripStretch("N-622", 5.9, 25.7, TravelDirection.INCREASING, 19.8, null),
                        new TripStretch("AP-68", 33.4, 27.4, TravelDirection.DECREASING, 6.0, null),
                        new TripStretch("A-624", 33.7, 43.6, TravelDirection.INCREASING, 9.8, null));
        // The streets, the slip roads and the roundabout.
        assertThat(route.otherKm()).isEqualTo(3.3);
    }

    @Test
    void leavesOutARoadDrivenForAFewMetresAndOneBideanHasNoPageFor() {
        Drive drive = new Drive(42.85).along(400, N622).along(5_000, A3600).along(12_000, AP68);

        TripRoute route = TripPlanner.plan(drive.route(), KNOWN, KILOMETRES, Map.of());

        assertThat(told(route)).extracting(TripStretch::road).containsExactly("AP-68");
        assertThat(route.otherKm()).isEqualTo(5.4);
    }

    @Test
    void tellsTwoStretchesOfARoadTheDriveLeavesAndComesBackTo() {
        Drive drive = new Drive(42.85).along(3_000, N622).along(9_000, AP68).along(4_000, N622);

        TripRoute route = TripPlanner.plan(drive.route(), KNOWN, KILOMETRES, Map.of());

        assertThat(told(route))
                .extracting(TripStretch::road, TripStretch::from, TripStretch::to)
                .containsExactly(tuple("N-622", 5.0, 8.0), tuple("AP-68", 52.0, 43.0), tuple("N-622", 17.0, 21.0));
    }

    @Test
    void countsARoadAsAWholeWhereItsKilometresAreNotKnownOrCannotBeBelieved() {
        Drive drive = new Drive(42.85).along(10_000, N622);

        // No kilometre point of the road is known.
        assertThat(told(TripPlanner.plan(drive.route(), KNOWN, new Lines(Map.of()), Map.of())))
                .containsExactly(new TripStretch("N-622", null, null, null, 10.0, null));
        // Its kilometres are counted some other way: ten driven where the points found say one.
        KilometreIndex other = new Lines(Map.of(N622, new Line(ROAD, 42.80, 44.00, 0, 10)));
        assertThat(told(TripPlanner.plan(drive.route(), KNOWN, other, Map.of())))
                .containsExactly(new TripStretch("N-622", null, null, null, 10.0, null));
    }

    @Test
    void movesAKilometreOutwardsWhereTheDriveJoinsTheRoadBeforeItsFirstKnownOne() {
        // The N-622's first known kilometre point is its sixth, a kilometre along from where the
        // drive joins it: what is told of starts at the fifth, so as to take in all that is driven.
        KilometreIndex fromItsSixth = new Lines(Map.of(N622, Line.northwards(ROAD, 42.86, 44.00, 6)));
        Drive drive = new Drive(42.85).along(10_000, N622);

        assertThat(told(TripPlanner.plan(drive.route(), KNOWN, fromItsSixth, Map.of())))
                .containsExactly(new TripStretch("N-622", 5.0, 15.0, TravelDirection.INCREASING, 10.0, null));
    }

    @Test
    void tellsARoadThatChangesItsNameOnTheWayUnderBoth() {
        // The map writes A-8 all the way; the A-8's kilometre points end four kilometres on, at its
        // 106th, and the AP-8's carry on from there, counted the same way.
        KilometreIndex bilbao = new Lines(
                Map.of(A8, Line.southwards(ROAD, 43.21, 43.25, 106), AP8, Line.southwards(ROAD, 43.25, 43.80, 50)));
        Set<RoadCode> known = Set.of(A8, AP8);
        Drive eastwards = new Drive(43.21).along(30_000, A8).along(10_000, AP8);

        assertThat(told(TripPlanner.plan(eastwards.route(), known, bilbao, Map.of())))
                .containsExactly(
                        new TripStretch("A-8", 110.0, 106.0, TravelDirection.DECREASING, 4.0, null),
                        new TripStretch("AP-8", 105.0, 69.0, TravelDirection.DECREASING, 36.0, null));
    }

    @Test
    void tellsACarriagewayWithTwoNamesUnderTheOneWhoseKilometresLieAlongIt() {
        // Between Donostia/San Sebastián and Irun the map writes AP-1 and AP-8 on one carriageway;
        // the AP-1's kilometre points are those of the road from Vitoria-Gasteiz, far from there.
        KilometreIndex irun = new Lines(Map.of(
                AP8, Line.southwards(ROAD, 43.00, 43.80, 0), AP1, Line.northwards(ROAD - 0.5, 42.00, 42.50, 78)));

        TripRoute route =
                TripPlanner.plan(new Drive(43.30).along(7_800, AP1, AP8).route(), Set.of(AP1, AP8), irun, Map.of());

        assertThat(told(route))
                .containsExactly(new TripStretch("AP-8", 50.0, 42.2, TravelDirection.DECREASING, 7.8, null));
        assertThat(route.otherKm()).isZero();
    }

    @Test
    void countsOnceACarriagewayToldBothAsItsRoadAndAsWhereAnotherCarriesOn() {
        // From Vitoria-Gasteiz the map writes AP-1 as far as Maltzaga and AP-1 and AP-8 from there on;
        // the AP-1's kilometre points end at Maltzaga, its 145th, where the AP-8's are at their 71st.
        KilometreIndex maltzaga = new Lines(
                Map.of(AP1, Line.northwards(ROAD, 42.90, 43.28, 107), AP8, Line.southwards(ROAD, 43.28, 43.80, 19)));
        Drive drive = new Drive(42.90).along(38_000, AP1).along(44_000, AP1, AP8);

        assertThat(told(TripPlanner.plan(drive.route(), Set.of(AP1, AP8), maltzaga, Map.of())))
                .containsExactly(
                        new TripStretch("AP-1", 107.0, 145.0, TravelDirection.INCREASING, 38.0, null),
                        new TripStretch("AP-8", 71.0, 27.0, TravelDirection.DECREASING, 44.0, null));
    }

    @Test
    void tellsALongStretchTheMapGivesNoCodeUnderTheRoadWhoseKilometresLieAlongIt() {
        // Westbound from Donostia/San Sebastián the map had DO for the AP-8's code, which is none.
        KilometreIndex gipuzkoa = new Lines(Map.of(AP8, Line.northwards(ROAD, 43.00, 44.00, 27)));
        Drive drive = new Drive(43.00).along(47_000).along(28_000, AP8).along(900);

        TripRoute route = TripPlanner.plan(drive.route(), Set.of(AP8, N622), gipuzkoa, Map.of());

        assertThat(told(route))
                .containsExactly(new TripStretch("AP-8", 27.0, 102.0, TravelDirection.INCREASING, 75.0, null));
        // The 900 metres after it are along the same kilometre points, and are a slip road for all that.
        assertThat(route.otherKm()).isEqualTo(0.9);
    }

    @Test
    void tellsAStretchUnderTheNameOfTheRoadWhoseKilometresLieAlongItWhenItsOwnDoNot() {
        Drive drive = new Drive(42.85).along(8_000, N622);
        // The N-622's kilometre points are elsewhere; the A-624's pass fifty metres from the stretch.
        KilometreIndex beside = new Lines(Map.of(
                N622,
                Line.northwards(ROAD + 0.4, 42.80, 44.00, 0),
                A624,
                Line.northwards(ROAD + 0.0005, 42.80, 44.00, 0)));
        assertThat(told(TripPlanner.plan(drive.route(), KNOWN, beside, Map.of())))
                .extracting(TripStretch::road, TripStretch::direction)
                .containsExactly(tuple("A-624", TravelDirection.INCREASING));

        // Half a kilometre away they are another road's: the one the map names counts, as a whole.
        KilometreIndex apart = new Lines(Map.of(
                N622,
                Line.northwards(ROAD + 0.4, 42.80, 44.00, 0),
                A624,
                Line.northwards(ROAD + 0.005, 42.80, 44.00, 0)));
        assertThat(told(TripPlanner.plan(drive.route(), KNOWN, apart, Map.of())))
                .containsExactly(new TripStretch("N-622", null, null, null, 8.0, null));
    }

    /**
     * A road its province renumbered, as the BI-2235 towards Bermeo was: the feeds' code has the page
     * and the kilometre points learnt at its first four kilometres; the map's, the BI-3215, has every
     * post of the road and no page.
     */
    static final KilometreIndex RENUMBERED = new Lines(
            Map.of(BI2235, Line.northwards(ROAD, 43.00, 43.04, 0), BI3215, Line.northwards(ROAD, 43.00, 43.30, 0)));

    @Test
    void tellsARoadTheMapGivesACodeWithNoPageUnderTheCodeOfItsPage() {
        Drive drive = new Drive(43.005).along(600).along(21_000, BI3215).along(400);

        TripRoute route = TripPlanner.plan(drive.route(), Set.of(BI2235), RENUMBERED, Map.of(BI3215, BI2235));

        // Under the name an incident on it is published by, with the kilometres of the posts the
        // other code has: all 21 km of it, and not the four that its own points span.
        assertThat(told(route))
                .containsExactly(new TripStretch("BI-2235", 1.1, 22.1, TravelDirection.INCREASING, 21.0, null));
        assertThat(route.otherKm()).isEqualTo(1.0);
        // Not knowing that the code is that road, nothing can be told of it.
        assertThat(told(TripPlanner.plan(drive.route(), Set.of(BI2235), RENUMBERED, Map.of())))
                .isEmpty();
    }

    @Test
    void tellsOnceARoadDrivenUnderBothItsCodes() {
        // The map's code for most of it, both on one step, and the feeds' own for the last of it.
        Drive drive = new Drive(43.01)
                .along(15_000, BI3215)
                .along(2_000, BI3215, BI2235)
                .along(3_000, BI2235);

        TripRoute route = TripPlanner.plan(drive.route(), Set.of(BI2235), RENUMBERED, Map.of(BI3215, BI2235));

        assertThat(told(route))
                .containsExactly(new TripStretch("BI-2235", 1.0, 21.0, TravelDirection.INCREASING, 20.0, null));
        assertThat(route.otherKm()).isZero();
    }

    /**
     * Vitoria-Gasteiz to Donostia/San Sebastián off the toll roads as it is: Álava's A-1 counts its
     * kilometres as far as the border, the feeds' N-1 picks them up in Gipuzkoa, and Navarra's 14 km
     * between the two have no kilometre point of either.
     */
    static final KilometreIndex THROUGH_NAVARRA = new Lines(Map.of(
            RoadCode.valueOf("A-1"), Line.northwards(ROAD, 42.80, 43.20, 350),
            RoadCode.valueOf("N-1"), Line.northwards(ROAD, 43.34, 43.80, 405)));

    @Test
    void tellsARoadThatChangesItsNameBeyondAStretchThatIsNoRoadOfBideans() {
        RoadCode a1 = RoadCode.valueOf("A-1");
        RoadCode n1 = RoadCode.valueOf("N-1");
        // The map writes A-1 all the way.
        Drive drive = new Drive(42.90).along(70_000, a1);

        TripRoute route = TripPlanner.plan(drive.route(), Set.of(a1, n1), THROUGH_NAVARRA, Map.of());

        // Each as far as its own kilometre points go, and Navarra's stretch under neither: it counts
        // with what is no road told, and is drawn with it.
        assertThat(told(route))
                .containsExactly(
                        new TripStretch("A-1", 360.0, 390.0, TravelDirection.INCREASING, 30.0, null),
                        new TripStretch("N-1", 405.0, 431.0, TravelDirection.INCREASING, 26.0, null));
        assertThat(route.otherKm()).isEqualTo(14.0);
        assertThat(route.otherLine().coordinates()).hasSize(1);
        assertThat(route.otherLine().coordinates().getFirst().getFirst().get(1)).isCloseTo(43.20, within(1e-9));
        assertThat(route.otherLine().coordinates().getFirst().getLast().get(1)).isCloseTo(43.34, within(1e-9));
        // And each drawn along what is driven of it.
        assertThat(route.stretches()
                        .get(0)
                        .line()
                        .coordinates()
                        .getFirst()
                        .getLast()
                        .get(1))
                .isCloseTo(43.20, within(1e-9));
        assertThat(route.stretches()
                        .get(1)
                        .line()
                        .coordinates()
                        .getFirst()
                        .getFirst()
                        .get(1))
                .isCloseTo(43.34, within(1e-9));
    }

    @Test
    void tellsItTheSameWhenItIsTheOtherNameThatTheMapWrites() {
        RoadCode a1 = RoadCode.valueOf("A-1");
        RoadCode n1 = RoadCode.valueOf("N-1");
        // N-1 all the way: its kilometre points are at the far end of the drive, and the A-1's at the
        // near one.
        Drive drive = new Drive(42.90).along(70_000, n1);

        TripRoute route = TripPlanner.plan(drive.route(), Set.of(a1, n1), THROUGH_NAVARRA, Map.of());

        assertThat(told(route))
                .containsExactly(
                        new TripStretch("A-1", 360.0, 390.0, TravelDirection.INCREASING, 30.0, null),
                        new TripStretch("N-1", 405.0, 431.0, TravelDirection.INCREASING, 26.0, null));
        assertThat(route.otherKm()).isEqualTo(14.0);
    }

    @Test
    void namesTheRoadsWithNoPageAndGivesEverythingThatIsNoRoadToldAsALine() {
        RoadCode bi635 = RoadCode.valueOf("BI-635");
        Drive drive = new Drive(42.85)
                .along(900) // the streets of the town it leaves
                .along(19_800, N622)
                .along(300) // a roundabout
                .along(13_400, bi635) // a road nothing was ever published about
                .along(400, A3600) // and a few metres of another
                .along(500);

        TripRoute route = TripPlanner.plan(drive.route(), KNOWN, KILOMETRES, Map.of());

        assertThat(told(route)).extracting(TripStretch::road).containsExactly("N-622");
        assertThat(route.otherKm()).isEqualTo(15.5);
        // The one that is driven as a road; of the other, no more than of a street.
        assertThat(route.otherRoads()).containsExactly(new OtherRoad("BI-635", 13.4));
        // What comes before the road told, and all that comes after it as one line: the drive is
        // drawn whole, from the place it leaves to the one it reaches.
        assertThat(route.otherLine()).satisfies(line -> {
            assertThat(line.coordinates()).hasSize(2);
            assertThat(line.coordinates().get(0).getFirst()).containsExactly(ROAD, 42.85);
            assertThat(line.coordinates().get(0).getLast().get(1)).isCloseTo(42.859, within(1e-9));
            assertThat(line.coordinates().get(1).getFirst().get(1)).isCloseTo(43.057, within(1e-9));
            assertThat(line.coordinates().get(1).getLast().get(1)).isCloseTo(43.203, within(1e-9));
        });
    }

    @Test
    void givesNoOtherLineForADriveThatIsAllAlongRoadsTold() {
        TripRoute route = TripPlanner.plan(new Drive(42.85).along(19_800, N622).route(), KNOWN, KILOMETRES, Map.of());

        assertThat(route.otherKm()).isZero();
        assertThat(route.otherRoads()).isEmpty();
        assertThat(route.otherLine()).isNull();
    }

    @Test
    void drawsEachStretchWithTheLinesItIsDrivenAlong() {
        Drive drive = new Drive(42.85)
                .along(900)
                .along(8_800, A624)
                .along(100) // a roundabout
                .along(1_000, A624);

        TripRoute route = TripPlanner.plan(drive.route(), KNOWN, KILOMETRES, Map.of());

        // The road's two parts, each as it is driven; the roundabout between them is no part of it.
        assertThat(route.stretches()).hasSize(1);
        assertThat(route.stretches().getFirst().line()).satisfies(line -> {
            assertThat(line.type()).isEqualTo("MultiLineString");
            assertThat(line.coordinates()).hasSize(2);
            assertThat(line.coordinates().get(0).getFirst()).containsExactly(ROAD, 42.859);
            assertThat(line.coordinates().get(0).getLast().get(1)).isCloseTo(42.947, within(1e-9));
            assertThat(line.coordinates().get(1).getFirst().get(1)).isCloseTo(42.948, within(1e-9));
            assertThat(line.coordinates().get(1).getLast().get(1)).isCloseTo(42.958, within(1e-9));
        });
    }

    @Test
    void cutsTheLineOfARoadThatChangesItsNameWhereItDoes() {
        KilometreIndex bilbao = new Lines(
                Map.of(A8, Line.southwards(ROAD, 43.21, 43.25, 106), AP8, Line.southwards(ROAD, 43.25, 43.80, 50)));
        Drive eastwards = new Drive(43.21).along(30_000, A8).along(10_000, AP8);

        List<TripStretch> stretches = TripPlanner.plan(eastwards.route(), Set.of(A8, AP8), bilbao, Map.of())
                .stretches();

        // The A-8 as far as its last kilometre point, and the AP-8 from there on: first the rest of
        // what the map calls A-8, then what it calls AP-8.
        assertThat(stretches.get(0).line().coordinates())
                .extracting(
                        line -> List.of(line.getFirst().get(1), line.getLast().get(1)))
                .satisfiesExactly(only -> {
                    assertThat(only.get(0)).isCloseTo(43.21, within(1e-9));
                    assertThat(only.get(1)).isCloseTo(43.25, within(1e-9));
                });
        assertThat(stretches.get(1).line().coordinates())
                .extracting(
                        line -> List.of(line.getFirst().get(1), line.getLast().get(1)))
                .satisfiesExactly(
                        rest -> {
                            assertThat(rest.get(0)).isCloseTo(43.25, within(1e-9));
                            assertThat(rest.get(1)).isCloseTo(43.51, within(1e-9));
                        },
                        own -> {
                            assertThat(own.get(0)).isCloseTo(43.51, within(1e-9));
                            assertThat(own.get(1)).isCloseTo(43.61, within(1e-9));
                        });
    }

    @Test
    void saysWhetherTheDriveGoesAlongATollRoadKnownOrNot() {
        Drive drive = new Drive(42.85).along(2_000, N622).toll(5_000, AP1);

        TripRoute route = TripPlanner.plan(drive.route(), KNOWN, KILOMETRES, Map.of());

        assertThat(route.tolls()).isTrue();
        assertThat(TripPlanner.roads(route)).containsExactly("N-622");
    }

    @Test
    void countsACarriagewayTwoRoadsShareOnceInWhatIsLeft() {
        Drive drive = new Drive(42.85).along(1_000).along(4_000, N622, A624).along(1_000);

        TripRoute route = TripPlanner.plan(drive.route(), KNOWN, KILOMETRES, Map.of());

        assertThat(TripPlanner.roads(route)).containsExactly("N-622", "A-624");
        assertThat(route.otherKm()).isEqualTo(2.0);
    }

    @Test
    void believesKilometresThatSpanAboutWhatWasDriven() {
        assertThat(TripPlanner.plausible(19.6, 19.8)).isTrue();
        assertThat(TripPlanner.plausible(0.4, 0.6)).isTrue();
        // Roads bend, and their kilometre points are joined by straight lines.
        assertThat(TripPlanner.plausible(8.5, 12.0)).isTrue();
        // The N-240 out of Vitoria-Gasteiz towards Durango, as its real kilometre points have it.
        assertThat(TripPlanner.plausible(6.4, 12.4)).isFalse();
        assertThat(TripPlanner.plausible(1.0, 10.0)).isFalse();
        assertThat(TripPlanner.plausible(30.0, 10.0)).isFalse();
        assertThat(TripPlanner.plausible(0.05, 0.6)).isFalse();
    }

    /** The stretches of a way of making a drive, without the lines they are drawn by. */
    static List<TripStretch> told(TripRoute route) {
        return route.stretches().stream()
                .map(stretch -> new TripStretch(
                        stretch.road(), stretch.from(), stretch.to(), stretch.direction(), stretch.km(), null))
                .toList();
    }

    /** A drive due north along the meridian, a hundred metres to each thousandth of a degree. */
    static final class Drive {

        private static final GeometryFactory WGS84 = new GeometryFactory(new PrecisionModel(), 4326);

        private final List<FeedRoute.Step> steps = new ArrayList<>();
        private double latitude;

        Drive(double latitude) {
            this.latitude = latitude;
        }

        Drive along(double metres, RoadCode... roads) {
            return step(metres, false, roads);
        }

        Drive toll(double metres, RoadCode... roads) {
            return step(metres, true, roads);
        }

        private Drive step(double metres, boolean toll, RoadCode... roads) {
            double start = latitude;
            latitude += metres / 100_000;
            // A vertex to a kilometre, and one at each end.
            List<Coordinate> path = new ArrayList<>();
            for (double km = 0; km * 1000 < metres; km++) {
                path.add(new Coordinate(ROAD, start + km / 100));
            }
            path.add(new Coordinate(ROAD, latitude));
            steps.add(new FeedRoute.Step(
                    List.of(roads),
                    metres,
                    point(start),
                    point(latitude),
                    toll,
                    WGS84.createLineString(path.toArray(Coordinate[]::new))));
            return this;
        }

        /** At a kilometre a minute. */
        FeedRoute route() {
            double metres = steps.stream().mapToDouble(FeedRoute.Step::metres).sum();
            return new FeedRoute(metres, metres * 0.06, List.copyOf(steps), null);
        }

        static Point point(double latitude) {
            return WGS84.createPoint(new Coordinate(ROAD, latitude));
        }
    }

    /**
     * A road's kilometre points: along a meridian between two latitudes, a kilometre to each hundredth
     * of a degree as the drives here are.
     *
     * @param km the kilometre at its southern end
     * @param toADegree how many kilometres it counts to a degree northwards: negative when it counts
     *     them southwards
     */
    record Line(double longitude, double south, double north, double km, double toADegree) {

        /** @param km the kilometre at its southern end */
        static Line northwards(double longitude, double south, double north, double km) {
            return new Line(longitude, south, north, km, 100);
        }

        /** @param km the kilometre at its northern end */
        static Line southwards(double longitude, double south, double north, double km) {
            return new Line(longitude, south, north, km + (north - south) * 100, -100);
        }
    }

    /** The kilometre points of some roads, each along its line. */
    record Lines(Map<RoadCode, Line> roads) implements KilometreIndex {

        @Override
        public Optional<NearestKilometre> kilometreAt(RoadCode road, Point point) {
            Line line = roads.get(road);
            if (line == null) {
                return Optional.empty();
            }
            double latitude = Math.max(line.south(), Math.min(line.north(), point.getY()));
            double metres = Math.hypot(point.getX() - line.longitude(), point.getY() - latitude) * 100_000;
            return Optional.of(new NearestKilometre(line.km() + (latitude - line.south()) * line.toADegree(), metres));
        }

        @Override
        public Optional<Point> locate(RoadCode road, double km) {
            Line line = roads.get(road);
            if (line == null) {
                return Optional.empty();
            }
            double latitude = line.south() + (km - line.km()) / line.toADegree();
            return latitude < line.south() - 1e-9 || latitude > line.north() + 1e-9
                    ? Optional.empty()
                    : Optional.of(new GeometryFactory(new PrecisionModel(), 4326)
                            .createPoint(new Coordinate(line.longitude(), latitude)));
        }

        @Override
        public Optional<LineString> trace(RoadCode road, double from, double to) {
            return Optional.empty();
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
