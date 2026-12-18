package com.asierortiz.bidean.feeds.osm;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import com.asierortiz.bidean.feeds.osm.OverpassClient.Member;
import com.asierortiz.bidean.feeds.osm.OverpassClient.Position;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.MultiPolygon;
import org.locationtech.jts.geom.Polygon;

/** A municipality's ground, from the ways that draw its limit. */
class OverpassTownFeedTests {

    static final GeometryFactory GEOMETRY = new GeometryFactory();

    @Test
    void joinsTheWaysOfALimitWhicheverWayEachWasDrawn() {
        // Three ways round a square, the second drawn backwards: neighbours share them, and each was
        // drawn once, for whichever of the two came first.
        MultiPolygon area = OverpassTownFeed.area(List.of(
                way("outer", -2.6, 43.0, -2.4, 43.0),
                way("outer", -2.4, 43.1, -2.4, 43.0),
                way("outer", -2.4, 43.1, -2.6, 43.1, -2.6, 43.0)));

        assertThat(area.getNumGeometries()).isEqualTo(1);
        assertThat(area.getSRID()).isEqualTo(4326);
        assertThat(area.getArea()).isCloseTo(0.2 * 0.1, within(1e-9));
        assertThat(area.covers(point(-2.5, 43.05))).isTrue();
    }

    @Test
    void takesAWayWithoutARoleForAnOuterOne() {
        MultiPolygon area = OverpassTownFeed.area(List.of(way("", -2.6, 43.0, -2.4, 43.0, -2.4, 43.1, -2.6, 43.0)));

        assertThat(area.isEmpty()).isFalse();
    }

    @Test
    void keepsEveryStretchOfGroundOfATownInSeveralPieces() {
        MultiPolygon area =
                OverpassTownFeed.area(List.of(square("outer", -2.6, 43.0, 0.2), square("outer", -2.0, 43.0, 0.1)));

        assertThat(area.getNumGeometries()).isEqualTo(2);
        assertThat(area.covers(point(-1.95, 43.05))).isTrue();
        assertThat(area.covers(point(-2.2, 43.05))).isFalse();
    }

    @Test
    void leavesOutTheGroundAnotherTownHoldsInside() {
        MultiPolygon area =
                OverpassTownFeed.area(List.of(square("outer", -2.6, 43.0, 0.2), square("inner", -2.55, 43.05, 0.05)));

        assertThat(area.getNumGeometries()).isEqualTo(1);
        assertThat(((Polygon) area.getGeometryN(0)).getNumInteriorRing()).isEqualTo(1);
        assertThat(area.covers(point(-2.52, 43.07))).isFalse();
        assertThat(area.covers(point(-2.45, 43.15))).isTrue();
    }

    @Test
    void hasNoGroundForALimitThatDoesNotClose() {
        assertThat(OverpassTownFeed.area(List.of(way("outer", -2.6, 43.0, -2.4, 43.0, -2.4, 43.1)))
                        .isEmpty())
                .isTrue();
    }

    @Test
    void passesOverTheMembersThatDrawNothing() {
        List<Member> members = new ArrayList<>();
        members.add(new Member("node", 1, "admin_centre", null));
        members.add(new Member("relation", 2, "subarea", null));
        members.add(new Member("way", 3, "outer", null));
        members.add(square("outer", -2.6, 43.0, 0.2));

        assertThat(OverpassTownFeed.area(members).getNumGeometries()).isEqualTo(1);
    }

    /** A way through longitude and latitude pairs. */
    static Member way(String role, double... lonLat) {
        List<Position> positions = new ArrayList<>();
        for (int i = 0; i < lonLat.length; i += 2) {
            positions.add(new Position(lonLat[i + 1], lonLat[i]));
        }
        return new Member("way", lonLat.length, role, positions);
    }

    /** A closed way round a square, from its south-west corner. */
    static Member square(String role, double lon, double lat, double side) {
        return way(role, lon, lat, lon + side, lat, lon + side, lat + side, lon, lat + side, lon, lat);
    }

    static org.locationtech.jts.geom.Point point(double lon, double lat) {
        return GEOMETRY.createPoint(new Coordinate(lon, lat));
    }
}
