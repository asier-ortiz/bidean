package com.asierortiz.bidean.courses;

import static org.assertj.core.api.Assertions.assertThat;

import com.asierortiz.bidean.feeds.FeedPlace;
import com.asierortiz.bidean.feeds.FeedPlace.Kind;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.PrecisionModel;

/** Around 43° N a thousandth of a degree of latitude is about 111 m. */
class PlacesTests {

    static final GeometryFactory WGS84 = new GeometryFactory(new PrecisionModel(), 4326);

    final Places places = new Places(List.of(
            place("Leza", Kind.VILLAGE, -2.640, 42.570),
            place("Gardelegi", Kind.VILLAGE, -2.680, 42.810),
            place("Errekaleor", Kind.HAMLET, -2.660, 42.900),
            place("Vitoria-Gasteiz", Kind.CITY, -2.670, 42.940)));

    @Test
    void namesAPointAfterTheNearestTownOrVillageCloseBy() {
        // 1.1 km from Gardelegi.
        assertThat(places.nameAt(new Coordinate(-2.680, 42.820))).isEqualTo("Gardelegi");
    }

    @Test
    void fallsBackToAHamletCloserStillThenToATownFartherAway() {
        // 2.2 km from Vitoria-Gasteiz, 1.1 km from Errekaleor.
        assertThat(places.nameAt(new Coordinate(-2.660, 42.910))).isEqualTo("Errekaleor");
        // 5.6 km from Vitoria-Gasteiz, too far from any hamlet.
        assertThat(places.nameAt(new Coordinate(-2.670, 42.990))).isEqualTo("Vitoria-Gasteiz");
        // Nowhere near anything.
        assertThat(places.nameAt(new Coordinate(-3.500, 43.500))).isNull();
    }

    static FeedPlace place(String name, Kind kind, double lon, double lat) {
        return new FeedPlace(name, kind, WGS84.createPoint(new Coordinate(lon, lat)));
    }
}
