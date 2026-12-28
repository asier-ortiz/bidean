package com.asierortiz.bidean.feeds.router;

import static org.assertj.core.api.Assertions.assertThat;

import com.asierortiz.bidean.shared.RoadCode;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.Coordinate;

/** What the routing engine writes, read into Bidean's terms. */
class OsrmRouteFeedTests {

    @Test
    void readsALineAsTheEngineWritesIt() {
        // The example of the format's own description: three points, latitude first.
        assertThat(OsrmRouteFeed.decode("_p~iF~ps|U_ulLnnqC_mqNvxq`@"))
                .containsExactly(
                        new Coordinate(-120.2, 38.5), new Coordinate(-120.95, 40.7), new Coordinate(-126.453, 43.252));
        assertThat(OsrmRouteFeed.decode("")).isEmpty();
    }

    @Test
    void readsTheRoadsAWayNames() {
        assertThat(OsrmRouteFeed.roads("N-I")).containsExactly(RoadCode.valueOf("N-1"));
        // Two roads on one carriageway, as the map writes them; and a code that is none.
        assertThat(OsrmRouteFeed.roads("AP-1; AP-8"))
                .containsExactly(RoadCode.valueOf("AP-1"), RoadCode.valueOf("AP-8"));
        assertThat(OsrmRouteFeed.roads("DO")).isEmpty();
        assertThat(OsrmRouteFeed.roads(null)).isEmpty();
    }

    @Test
    void readsTheDayOfTheMap() {
        assertThat(OsrmRouteFeed.mapDate("2026-12-26T21:21:21Z")).isEqualTo(LocalDate.of(2026, 12, 26));
        assertThat(OsrmRouteFeed.mapDate("any")).isNull();
        assertThat(OsrmRouteFeed.mapDate(null)).isNull();
    }
}
