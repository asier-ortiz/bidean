package com.asierortiz.bidean.roads;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.MultiLineString;
import org.locationtech.jts.geom.MultiPolygon;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.geom.PrecisionModel;

/** How much of a road's course lies within a town. */
class TownRoadsTests {

    static final GeometryFactory WGS84 = new GeometryFactory(new PrecisionModel(), 4326);

    /** A hundredth of a degree square at the latitude of Bilbao: about 810 m wide and 1,113 m tall. */
    static final MultiPolygon TOWN = WGS84.createMultiPolygon(new Polygon[] {
        WGS84.createPolygon(new Coordinate[] {
            new Coordinate(-2.93, 43.26),
            new Coordinate(-2.92, 43.26),
            new Coordinate(-2.92, 43.27),
            new Coordinate(-2.93, 43.27),
            new Coordinate(-2.93, 43.26)
        })
    });

    @Test
    void measuresOnlyTheStretchInside() {
        // West to east through the middle, starting and ending well outside.
        assertThat(TownRoads.metresWithin(course(-3.0, 43.265, -2.8, 43.265), TOWN))
                .isCloseTo(810, within(5.0));
        // South to north.
        assertThat(TownRoads.metresWithin(course(-2.925, 43.2, -2.925, 43.3), TOWN))
                .isCloseTo(1113, within(5.0));
    }

    @Test
    void addsUpTheCarriagewaysAndTheTimesARoadComesBackIn() {
        MultiLineString twoCarriageways = WGS84.createMultiLineString(new LineString[] {
            line(-3.0, 43.264, -2.8, 43.264), line(-3.0, 43.266, -2.8, 43.266),
        });

        assertThat(TownRoads.metresWithin(twoCarriageways, TOWN)).isCloseTo(1620, within(10.0));
    }

    @Test
    void measuresNothingOfARoadThatStaysOutside() {
        assertThat(TownRoads.metresWithin(course(-2.5, 43.0, -2.4, 43.1), TOWN)).isZero();
        // Within the rectangle around a town that is not one, the road may still miss its ground.
        assertThat(TownRoads.metresWithin(course(-2.95, 43.255, -2.90, 43.255), TOWN))
                .isZero();
    }

    static MultiLineString course(double... lonLat) {
        return WGS84.createMultiLineString(new LineString[] {line(lonLat)});
    }

    static LineString line(double... lonLat) {
        Coordinate[] points = new Coordinate[lonLat.length / 2];
        for (int i = 0; i < points.length; i++) {
            points[i] = new Coordinate(lonLat[2 * i], lonLat[2 * i + 1]);
        }
        return WGS84.createLineString(points);
    }
}
