package com.asierortiz.bidean.history;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

import com.asierortiz.bidean.shared.RoadCode;
import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.Coordinate;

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
}
