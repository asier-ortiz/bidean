package com.asierortiz.bidean.history;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import com.asierortiz.bidean.shared.RoadCode;
import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Envelope;

class KilometrePointsTests {

    static final RoadCode AP68 = RoadCode.valueOf("AP-68");

    final KilometrePoints index = KilometrePoints.builder()
            .add(AP68, 10, -2.90, 43.00)
            .add(AP68, 11, -2.89, 43.01)
            .add(AP68, 12, -2.88, 43.02)
            .add(AP68, 20, -2.80, 43.10)
            .build();

    @Test
    void placesAKilometreBetweenTheTwoKnownAroundIt() {
        Coordinate point = index.locate(AP68, 10.5).orElseThrow().getCoordinate();

        assertThat(point.x).isCloseTo(-2.895, within(1e-9));
        assertThat(point.y).isCloseTo(43.005, within(1e-9));
    }

    @Test
    void refusesToGuessAcrossALongGap() {
        assertThat(index.locate(AP68, 16)).isEmpty();
        assertThat(index.locate(AP68, 12.4)).isPresent();
        assertThat(index.locate(AP68, 30)).isEmpty();
        assertThat(index.locate(RoadCode.valueOf("A-8"), 10)).isEmpty();
    }

    @Test
    void tracesAStretchThroughEveryKnownKilometre() {
        var line = index.trace(AP68, 12, 10.5).orElseThrow();

        assertThat(line.getCoordinates()).extracting(c -> c.x).containsExactly(-2.895, -2.89, -2.88);
    }

    @Test
    void doesNotTraceAcrossAGap() {
        assertThat(index.trace(AP68, 11, 20)).isEmpty();
        assertThat(index.trace(AP68, 11, 11)).isEmpty();
    }

    @Test
    void listsEveryPointRoadByRoadInNaturalOrder() {
        var index = KilometrePoints.builder()
                .add(RoadCode.valueOf("BI-30"), 2, -2.9, 43.2)
                .add(AP68, 11, -2.89, 43.01)
                .add(RoadCode.valueOf("A-8"), 7, -2.5, 43.3)
                .add(AP68, 10, -2.90, 43.00)
                .build();

        assertThat(index.points())
                .extracting(point -> point.road().value() + " " + point.km())
                .containsExactly("A-8 7", "AP-68 10", "AP-68 11", "BI-30 2");
        assertThat(index.points().get(1)).isEqualTo(new KilometreLocation(AP68, 10, -2.90, 43.00));
    }

    @Test
    void boundsEveryKnownKilometreOfARoad() {
        assertThat(index.extent(AP68)).contains(new Envelope(-2.90, -2.80, 43.00, 43.10));
        assertThat(index.extent(RoadCode.valueOf("A-8"))).isEmpty();
    }

    @Test
    void outlinesTheRoadBrokenAtItsGaps() {
        var outline = index.outline(AP68).orElseThrow();

        // Kilometre 20 is alone past the gap after 12: no line can be drawn to it.
        assertThat(outline.getNumGeometries()).isEqualTo(1);
        assertThat(outline.getGeometryN(0).getCoordinates())
                .extracting(c -> c.x)
                .containsExactly(-2.90, -2.89, -2.88);
        assertThat(index.outline(RoadCode.valueOf("A-8"))).isEmpty();
    }

    @Test
    void outlinesEachStretchOnBothSidesOfAGap() {
        var index = KilometrePoints.builder()
                .add(AP68, 10, -2.90, 43.00)
                .add(AP68, 11, -2.89, 43.01)
                .add(AP68, 20, -2.80, 43.10)
                .add(AP68, 21, -2.79, 43.11)
                .build();

        assertThat(index.outline(AP68).orElseThrow().getNumGeometries()).isEqualTo(2);
    }
}
