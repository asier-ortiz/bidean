package com.asierortiz.bidean.feeds.datex;

import static org.assertj.core.api.Assertions.assertThat;

import com.asierortiz.bidean.shared.KilometrePoint;
import com.asierortiz.bidean.shared.RoadCode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class JunctionRoadTests {

    /** Every name of the kind in the publication of 18 Dec 2026. */
    @ParameterizedTest
    @CsvSource(delimiter = '|', textBlock = """
                    GI-20-5                | GI-20  | 5
                    N-634-63               | N-634  | 63
                    AP-8-121-E             | AP-8   | 121
                    GI-636-10-E            | GI-636 | 10
                    GI-20-10-3-1           | GI-20  | 10
                    N-I-434                | N-1    | 434
                    GI-20-7-Enlace Loiola, | GI-20  | 7
                    RAMAL AP8 121 E        | AP-8   | 121
                    """)
    void readsTheRoadAndTheKilometreOfAJunction(String name, String road, int km) {
        assertThat(JunctionRoad.parse(name)).contains(new JunctionRoad(RoadCode.valueOf(road), new KilometrePoint(km)));
    }

    @Test
    void readsARoadThatGoesByTwoNamesAsTheOneItIs() {
        // The BI-10 is the A-8 between Larraskitu and Trapaga, and the N-637 became the BI-30.
        assertThat(JunctionRoad.parse("BI-10-120-E")).map(JunctionRoad::road).contains(RoadCode.valueOf("A-8"));
        assertThat(JunctionRoad.parse("RAMAL N637 12 S"))
                .map(JunctionRoad::road)
                .contains(RoadCode.valueOf("BI-30"));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "GI-20", "N-I", "Calle Autonomía", "RAMAL", "RAMAL AP8", "GI-20-Enlace Loiola", "20-5"})
    void leavesAloneWhatIsNotAJunction(String name) {
        assertThat(JunctionRoad.parse(name)).isEmpty();
    }
}
