package com.asierortiz.bidean.history;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import com.asierortiz.bidean.TestcontainersConfiguration;
import com.asierortiz.bidean.feeds.FeedIncidence;
import com.asierortiz.bidean.feeds.FeedIncidencePage;
import com.asierortiz.bidean.feeds.FeedPosition;
import com.asierortiz.bidean.feeds.FeedUnavailableException;
import com.asierortiz.bidean.feeds.IncidenceFeed;
import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.KilometrePoint;
import com.asierortiz.bidean.shared.RoadCode;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.PrecisionModel;
import org.springframework.batch.core.BatchStatus;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.cache.CacheManager;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

/**
 * The import job against a real PostGIS, with the feed played by a mock: what it keeps, what it skips,
 * how it resumes after a failure, and what the statistics then say.
 */
@ApplicationModuleTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
// One incident per transaction, so that a failure leaves committed progress to resume from.
@TestPropertySource(properties = "bidean.history.chunk-size=1")
class HistoryModuleTests {

    static final LocalDate DAY_1 = LocalDate.of(2026, 12, 11);
    static final LocalDate DAY_2 = LocalDate.of(2026, 12, 12);

    @MockitoBean
    IncidenceFeed feed;

    @Autowired
    HistoryImports imports;

    @Autowired
    JdbcKilometreIndex kilometres;

    @Autowired
    KilometreAnchors anchors;

    @Autowired
    HistoryByRoad byRoad;

    @Autowired
    Towns towns;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    CacheManager caches;

    @Autowired
    MockMvcTester mvc;

    @BeforeEach
    void startEmpty() {
        jdbc.sql("DELETE FROM historical_incident").update();
        jdbc.sql("DELETE FROM kilometre_point").update();
        jdbc.sql("DELETE FROM kilometre_anchor").update();
        jdbc.sql("DELETE FROM official_kilometre_point").update();
        caches.getCacheNames().forEach(name -> caches.getCache(name).clear());
    }

    @Test
    void keepsTheTrafficDirectoratesRoadIncidentsAndSkipsUnreadableOnes() throws Exception {
        given(feed.page(DAY_1, 1))
                .willReturn(page(
                        2,
                        accident("1", 30, "2026-12-11T08:15:00Z"),
                        incidence("5", "2", IncidentType.ROADWORKS, null, null, "2026-12-11T09:00:00Z", false),
                        incidence("1", "3", IncidentType.WEATHER, "N-240", 30.0, "2026-12-11T07:30:00Z", true)));
        given(feed.page(DAY_1, 2))
                .willReturn(page(2, incidence("1", "4", IncidentType.ACCIDENT, "AP-68", 31.0, null, false)));
        given(feed.page(DAY_2, 1))
                .willReturn(
                        page(1, accident("1", 30, "2026-12-11T08:15:00Z"), accident("6", 31, "2026-12-12T18:40:00Z")));

        assertThat(imports.range(DAY_1, DAY_2)).isEqualTo(BatchStatus.COMPLETED);

        // The accident listed on both days is stored once; the city's works, the mountain pass bulletin
        // and the record without a start date are not stored at all.
        assertThat(jdbc.sql("SELECT incidence_id FROM historical_incident ORDER BY incidence_id")
                        .query(String.class)
                        .list())
                .containsExactly("1", "6");
        assertThat(skipped()).isEqualTo(1);
    }

    @Test
    void resumesAnInterruptedBackfillWhereItStopped() throws Exception {
        given(feed.page(any(), anyInt())).willReturn(page(1));
        given(feed.page(DAY_1, 1)).willReturn(page(1, accident("1", 30, "2026-12-11T08:15:00Z")));
        given(feed.page(DAY_2, 1))
                .willThrow(new FeedUnavailableException("Open Data Euskadi is down", new RuntimeException()))
                .willReturn(page(1, accident("2", 31, "2026-12-12T10:00:00Z")));

        assertThat(imports.backfillUntil(DAY_1, DAY_2)).isEqualTo(BatchStatus.FAILED);
        assertThat(imports.backfillUntil(DAY_1, DAY_2)).isEqualTo(BatchStatus.COMPLETED);

        // The restart did not read the first day again.
        verify(feed, times(1)).page(DAY_1, 1);
        assertThat(jdbc.sql("SELECT count(*) FROM historical_incident")
                        .query(Integer.class)
                        .single())
                .isEqualTo(2);
        // A completed backfill is not run a second time.
        assertThat(imports.backfillUntil(DAY_1, DAY_2)).isEqualTo(BatchStatus.COMPLETED);
        verify(feed, times(2)).page(DAY_2, 1);
    }

    @Test
    void learnsWhereEachKilometreIsAndServesTheRoadsHistory() throws Exception {
        given(feed.page(any(), anyInt())).willReturn(page(1));
        given(feed.page(DAY_1, 1))
                .willReturn(page(
                        1,
                        accident("1", 30, "2026-12-11T08:15:00Z", -2.900, 43.000),
                        accident("2", 30, "2026-12-11T09:15:00Z", -2.902, 43.002),
                        accident("3", 31, "2026-12-11T17:20:00Z", -2.890, 43.010),
                        accident("4", 31, "2026-12-11T17:40:00Z", -2.892, 43.012)));

        imports.range(DAY_1, DAY_1);

        assertThat(kilometres.size()).isEqualTo(2);
        assertThat(kilometres.locate(RoadCode.valueOf("AP-68"), 30.5)).isPresent();
        // All four in Zuia: the town lies at their median position, to place destinations named after it.
        assertThat(towns.locations()).singleElement().satisfies(town -> {
            assertThat(town.name()).isEqualTo("Zuia");
            assertThat(town.longitude()).isCloseTo(-2.896, within(1e-9));
            assertThat(town.latitude()).isCloseTo(43.006, within(1e-9));
        });

        assertThat(mvc.get().uri("/api/v1/history/roads/ap68?from=2026-12-01&to=2026-12-31"))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat().extractingPath("$.kilometres[*].km").isEqualTo(List.of(30, 31));
                    json.assertThat()
                            .extractingPath("$.kilometres[0].accidents")
                            .isEqualTo(2);
                    json.assertThat().extractingPath("$.byType.ACCIDENT").isEqualTo(4);
                    // 08:15 UTC on a Friday is 09:15 in Bilbao.
                    json.assertThat().extractingPath("$.hours[0].weekday").isEqualTo(5);
                    json.assertThat().extractingPath("$.hours[0].hour").isEqualTo(9);
                });
        assertThat(mvc.get().uri("/api/v1/history/hexagons?from=2026-12-01&to=2026-12-31&type=ACCIDENT"))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat()
                            .extractingPath("$.features[0].geometry.type")
                            .isEqualTo("Polygon");
                    json.assertThat()
                            .extractingPath("$.features[*].properties.count")
                            .asList()
                            .isNotEmpty();
                });
    }

    @Test
    void ordersTheTownsOfARoadByTheirKilometresAndLeavesStrayRecordsOut() throws Exception {
        List<FeedIncidence> incidences = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            incidences.add(inTown("z" + i, 74 + i * 0.1, "Zambrana"));
            incidences.add(inTown("b" + i, 1 + i * 0.1, "Bilbao"));
            incidences.add(inTown("o" + i, 18 + i * 0.1, "Orozko"));
        }
        // Two incidents filed in a town the AP-68 does not run through.
        incidences.add(inTown("v1", 38, "Vitoria-Gasteiz"));
        incidences.add(inTown("v2", 38, "Vitoria-Gasteiz"));
        given(feed.page(any(), anyInt())).willReturn(page(1));
        given(feed.page(DAY_1, 1)).willReturn(page(1, incidences.toArray(FeedIncidence[]::new)));

        imports.range(DAY_1, DAY_1);

        assertThat(byRoad.summarize())
                .singleElement()
                .satisfies(road -> assertThat(road.towns()).containsExactly("Bilbao", "Orozko", "Zambrana"));
    }

    @Test
    void placesKilometresWhereTheLiveFeedDoesFirst() {
        Instant seen = Instant.parse("2026-12-15T10:00:00Z");
        RoadCode ap68 = RoadCode.valueOf("AP-68");
        RoadCode gi20 = RoadCode.valueOf("GI-20");
        RoadCode bi634 = RoadCode.valueOf("BI-634");
        // The history puts km 30 of the AP-68 in one place, twice...
        historical("1", ap68, 30, -2.900, 43.000);
        historical("2", ap68, 30, -2.900, 43.000);
        // ...the feed in another, once: where the Traffic Directorate puts it now.
        anchors.record("GUID_1", ap68, 30, point(-2.950, 43.050), seen);
        // A road the history does not cover at all.
        anchors.record("GUID_2", gi20, 10, point(-1.980, 43.290), seen);
        // A kilometre with decimals stands for no kilometre point.
        anchors.record("GUID_3", gi20, 11.3, point(-1.970, 43.295), seen);
        // Km 2 of the BI-634 lies some 20 km from km 1 and km 3, which lie together: misplaced.
        for (String id : List.of("a", "b")) {
            historical("1" + id, bi634, 1, -2.900, 43.000);
            historical("2" + id, bi634, 2, -2.700, 43.100);
            historical("3" + id, bi634, 3, -2.890, 43.008);
        }

        kilometres.rebuild();
        kilometres.load();

        assertThat(kilometres.locate(ap68, 30)).hasValueSatisfying(at -> {
            assertThat(at.getX()).isCloseTo(-2.950, within(1e-9));
            assertThat(at.getY()).isCloseTo(43.050, within(1e-9));
        });
        assertThat(kilometres.points())
                .filteredOn(point -> point.road().equals(gi20))
                .extracting(KilometreLocation::km)
                .containsExactly(10);
        assertThat(kilometres.points())
                .filteredOn(point -> point.road().equals(bi634))
                .extracting(KilometreLocation::km)
                .containsExactly(1, 3);
    }

    @Test
    void prefersTheOfficialPostsToWhatTheFeedAndTheHistorySay() {
        RoadCode ap68 = RoadCode.valueOf("AP-68");
        historical("1", ap68, 30, -2.900, 43.000);
        historical("2", ap68, 30, -2.900, 43.000);
        anchors.record("GUID_1", ap68, 30, point(-2.950, 43.050), Instant.parse("2026-12-15T10:00:00Z"));
        jdbc.sql("""
                        INSERT INTO official_kilometre_point (road, km, location)
                        VALUES ('AP-68', 30, ST_SetSRID(ST_MakePoint(-2.910, 43.010), 4326)),
                               ('AP-68', 31, ST_SetSRID(ST_MakePoint(-2.905, 43.018), 4326))
                        """).update();

        kilometres.rebuild();
        kilometres.load();

        assertThat(kilometres.locate(ap68, 30)).hasValueSatisfying(at -> {
            assertThat(at.getX()).isCloseTo(-2.910, within(1e-9));
            assertThat(at.getY()).isCloseTo(43.010, within(1e-9));
        });
        assertThat(kilometres.points())
                .filteredOn(point -> point.road().equals(ap68))
                .extracting(KilometreLocation::km)
                .containsExactly(30, 31);
    }

    @Test
    void leavesOutTheOfficialPostsThatCountARoadsKilometresFromElsewhere() {
        // The A-3100 was the N-1 and keeps its posts; the feeds publish it from its own kilometre 0.
        RoadCode a3100 = RoadCode.valueOf("A-3100");
        historical("1", a3100, 13, -2.560, 42.850);
        historical("2", a3100, 13, -2.560, 42.850);
        historical("3", a3100, 14, -2.550, 42.851);
        historical("4", a3100, 14, -2.550, 42.851);
        jdbc.sql("""
                        INSERT INTO official_kilometre_point (road, km, location)
                        VALUES ('A-3100', 363, ST_SetSRID(ST_MakePoint(-2.561, 42.850), 4326)),
                               ('A-3100', 364, ST_SetSRID(ST_MakePoint(-2.551, 42.851), 4326))
                        """).update();

        kilometres.rebuild();
        kilometres.load();

        assertThat(kilometres.points())
                .filteredOn(point -> point.road().equals(a3100))
                .extracting(KilometreLocation::km)
                .containsExactly(13, 14);
    }

    @Test
    void shipsTheOfficialPostsOfTheBasqueCountry() {
        var posts = OfficialKilometrePoints.read();

        assertThat(posts).hasSizeGreaterThan(4000);
        // The A-1 crosses Álava; its Gipuzkoa stretch is the feeds' N-1, and no post stands alone.
        assertThat(posts)
                .filteredOn(post -> post.road().equals(RoadCode.valueOf("A-1")))
                .extracting(OfficialKilometrePoints.Post::km)
                .allSatisfy(km -> assertThat(km).isBetween(321, 391));
        assertThat(posts)
                .filteredOn(post -> post.road().equals(RoadCode.valueOf("N-1")))
                .hasSizeGreaterThan(40);
        // OpenStreetMap's and the IGN's N-121-A is the feeds' N-121A.
        assertThat(posts).anySatisfy(post -> assertThat(post.road()).isEqualTo(RoadCode.valueOf("N-121A")));
        assertThat(posts).allSatisfy(post -> {
            assertThat(post.longitude()).isBetween(-3.6, -1.6);
            assertThat(post.latitude()).isBetween(42.3, 43.6);
        });
    }

    @Test
    void keepsOneFeedPointPerIncidentAndKilometre() {
        RoadCode gi20 = RoadCode.valueOf("GI-20");
        anchors.record("GUID_1", gi20, 10, point(-1.980, 43.290), Instant.parse("2026-12-15T10:00:00Z"));
        anchors.record("GUID_1", gi20, 10, point(-1.981, 43.291), Instant.parse("2026-12-15T10:05:00Z"));

        assertThat(jdbc.sql("SELECT count(*) FROM kilometre_anchor")
                        .query(Integer.class)
                        .single())
                .isEqualTo(1);
        assertThat(jdbc.sql("SELECT ST_X(location) FROM kilometre_anchor")
                        .query(Double.class)
                        .single())
                .isCloseTo(-1.981, within(1e-9));
    }

    @Test
    void rebuildsTheIndexFromTwoImportsAtOnce() throws Exception {
        given(feed.page(any(), anyInt())).willReturn(page(1));
        given(feed.page(DAY_1, 1))
                .willReturn(
                        page(1, accident("1", 30, "2026-12-11T08:15:00Z"), accident("2", 30, "2026-12-11T09:15:00Z")));
        imports.range(DAY_1, DAY_1);

        try (var threads = java.util.concurrent.Executors.newVirtualThreadPerTaskExecutor()) {
            var first = threads.submit(() -> kilometres.rebuild());
            var second = threads.submit(() -> kilometres.rebuild());
            first.get();
            second.get();
        }

        assertThat(jdbc.sql("SELECT count(*) FROM kilometre_point")
                        .query(Integer.class)
                        .single())
                .isEqualTo(1);
    }

    @Test
    void findsTheGapsInThePublication() throws Exception {
        given(feed.page(any(), anyInt())).willReturn(page(1));
        given(feed.page(LocalDate.of(2026, 11, 1), 1)).willReturn(page(1, accident("1", 30, "2026-11-01T10:00:00Z")));
        given(feed.page(LocalDate.of(2026, 11, 20), 1)).willReturn(page(1, accident("2", 30, "2026-11-20T10:00:00Z")));

        imports.range(LocalDate.of(2026, 11, 1), LocalDate.of(2026, 11, 20));

        assertThat(mvc.get().uri("/api/v1/history/coverage"))
                .hasStatusOk()
                .bodyJson()
                .isEqualTo("""
                        {"firstDay": "2026-11-01", "lastDay": "2026-11-20", "incidents": 2,
                         "gaps": [{"from": "2026-11-02", "to": "2026-11-19", "days": 18}]}
                        """);
        // Both queries take no parameters; each must still get its own cached answer.
        assertThat(byRoad.summarize())
                .singleElement()
                .satisfies(road -> assertThat(road.incidents()).isEqualTo(2));
    }

    private int skipped() {
        return jdbc.sql("SELECT sum(process_skip_count) FROM batch_step_execution")
                .query(Integer.class)
                .single();
    }

    private static FeedIncidencePage page(int totalPages, FeedIncidence... incidences) {
        return new FeedIncidencePage(totalPages, List.of(incidences));
    }

    private static FeedIncidence accident(String id, double km, String startedAt) {
        return accident(id, km, startedAt, -2.8997, 43.0085);
    }

    private static FeedIncidence accident(String id, double km, String startedAt, double lon, double lat) {
        return new FeedIncidence(
                "1",
                id,
                IncidentType.ACCIDENT,
                "Accidente",
                "Alcance",
                "Blanco",
                false,
                RoadCode.valueOf("AP-68"),
                new KilometrePoint(km),
                new KilometrePoint(km),
                "BILBAO",
                "Zuia",
                "ARABA",
                Instant.parse(startedAt),
                new FeedPosition(lon, lat, FeedPosition.WGS84));
    }

    private static FeedIncidence inTown(String id, double km, String municipality) {
        return new FeedIncidence(
                "1",
                id,
                IncidentType.ACCIDENT,
                "Accidente",
                null,
                null,
                false,
                RoadCode.valueOf("AP-68"),
                new KilometrePoint(km),
                null,
                null,
                municipality,
                null,
                Instant.parse("2026-12-11T08:15:00Z"),
                null);
    }

    private static FeedIncidence incidence(
            String source, String id, IncidentType type, String road, Double km, String startedAt, boolean bulletin) {
        return new FeedIncidence(
                source,
                id,
                type,
                null,
                null,
                null,
                bulletin,
                road == null ? null : RoadCode.valueOf(road),
                km == null ? null : new KilometrePoint(km),
                null,
                null,
                null,
                null,
                startedAt == null ? null : Instant.parse(startedAt),
                null);
    }

    private static final GeometryFactory WGS84 = new GeometryFactory(new PrecisionModel(), 4326);

    private static Point point(double lon, double lat) {
        return WGS84.createPoint(new Coordinate(lon, lat));
    }

    /** An incident of the history at one kilometre, stored as the import would. */
    private void historical(String id, RoadCode road, int km, double lon, double lat) {
        jdbc.sql("""
                        INSERT INTO historical_incident (source_id, incidence_id, type, road, km_from, started_at,
                                                         location, imported_at)
                        VALUES (1, :id, 'ACCIDENT', :road, :km, now(), ST_SetSRID(ST_MakePoint(:lon, :lat), 4326), now())
                        """)
                .param("id", id)
                .param("road", road.value())
                .param("km", km)
                .param("lon", lon)
                .param("lat", lat)
                .update();
    }
}
