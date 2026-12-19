package com.asierortiz.bidean.cameras;

import static com.github.tomakehurst.wiremock.client.WireMock.aResponse;
import static com.github.tomakehurst.wiremock.client.WireMock.any;
import static com.github.tomakehurst.wiremock.client.WireMock.get;
import static com.github.tomakehurst.wiremock.client.WireMock.getRequestedFor;
import static com.github.tomakehurst.wiremock.client.WireMock.urlPathEqualTo;
import static com.github.tomakehurst.wiremock.core.WireMockConfiguration.wireMockConfig;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.tuple;
import static org.assertj.core.api.Assertions.within;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.BDDMockito.given;

import com.asierortiz.bidean.TestcontainersConfiguration;
import com.asierortiz.bidean.courses.RoadCourses;
import com.asierortiz.bidean.feeds.CameraFeed;
import com.asierortiz.bidean.feeds.FeedCamera;
import com.asierortiz.bidean.feeds.FeedPosition;
import com.asierortiz.bidean.shared.KilometrePoint;
import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.towns.Province;
import com.asierortiz.bidean.towns.Town;
import com.asierortiz.bidean.towns.TownAreas;
import com.github.benmanes.caffeine.cache.Ticker;
import com.github.tomakehurst.wiremock.junit5.WireMockExtension;
import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.IntStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.RegisterExtension;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Envelope;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.geom.PrecisionModel;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.cache.CacheManager;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

@ApplicationModuleTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class CamerasModuleTests {

    /** Plays the camera publishers' image servers. */
    @RegisterExtension
    static WireMockExtension publisher = WireMockExtension.newInstance()
            .options(wireMockConfig().dynamicPort())
            .build();

    static final byte[] JPEG = {(byte) 0xFF, (byte) 0xD8, (byte) 0xFF, (byte) 0xE0, 0, 0x10, 'J', 'F', 'I', 'F'};

    static final URI IMAGE = URI.create("http://www.bizkaimove.com/camaras/cam1.jpg");

    /** The time the image cache goes by, in nanoseconds: it passes only when a test says so. */
    static final AtomicLong CACHE_TIME = new AtomicLong();

    @TestConfiguration
    static class CacheTime {

        @Bean
        Ticker cacheTime() {
            return CACHE_TIME::get;
        }
    }

    @MockitoBean
    CameraFeed feed;

    /** Names no place unless a test says so. */
    @MockitoBean
    RoadCourses courses;

    /** Knows no town unless a test says so. */
    @MockitoBean
    TownAreas townAreas;

    @Autowired
    CameraIngestion ingestion;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    CamerasByRoad byRoad;

    @Autowired
    CacheManager caches;

    @Autowired
    CameraSnapshots snapshots;

    @Autowired
    MockMvcTester mvc;

    @BeforeEach
    void startEmpty() {
        jdbc.sql("DELETE FROM camera").update();
        caches.getCache("camera-images").clear();
    }

    @Test
    void transformsProjectedPositionsToWgs84() {
        given(feed.fetchAll()).willReturn(List.of(kukularra(IMAGE), nanclares()));

        ingestion.refresh();

        // Kukularra junction, Barakaldo: published as ETRS89 / UTM 30N metres.
        assertThat(position("2:77")).satisfies(lonLat -> {
            assertThat(lonLat[0]).isCloseTo(-2.9608, within(0.0005));
            assertThat(lonLat[1]).isCloseTo(43.3048, within(0.0005));
        });
        assertThat(position("1:60")).containsExactly(-2.7812, 42.8182);
    }

    @Test
    void forgetsPositionsFarFromTheBasqueCountry() {
        given(feed.fetchAll()).willReturn(List.of(abetxukoPublishedNearParis()));

        ingestion.refresh();

        assertThat(jdbc.sql("SELECT location IS NULL FROM camera WHERE id = '1:128'")
                        .query(Boolean.class)
                        .single())
                .isTrue();
    }

    @Test
    void keepsOnlyRoadCamerasWithASnapshot() {
        given(feed.fetchAll()).willReturn(List.of(kukularra(IMAGE), kukularraWithoutImage(), plazaMoyua()));

        assertThat(ingestion.refresh()).isEqualTo(1);

        assertThat(storedIds()).containsExactly("2:77");
    }

    @Test
    void namesACameraAsADriverWouldKnowIt() {
        // Bizkaia labels its cameras, and on the AP-8 publishes nothing but the device's code.
        given(courses.placeAt(argThat(point -> point != null && point.getX() < -2.4)))
                .willReturn(Optional.of("Zaldibar"));
        given(feed.fetchAll())
                .willReturn(List.of(
                        bizkaia("2:13", "CCTV 105 - Bilbao Oeste (Miraflores)", -2.93, 43.24),
                        bizkaia("2:20", "CCTV 205 - Cámara DOMO en Nudo Asua", -2.92, 43.29),
                        bizkaia("2:30", "ZAL_DOM_002A (E2ECME013) PK 78+050", -2.55, 43.17),
                        bizkaia("2:40", "CCTV 606", -2.30, 43.20),
                        nanclares()));

        ingestion.refresh();

        assertThat(jdbc.sql("SELECT name FROM camera ORDER BY id")
                        .query(String.class)
                        .list())
                .containsExactly("Nanclares 1", "Bilbao Oeste (Miraflores)", "Nudo Asua", "Zaldibar", "AP-8");
    }

    @Test
    void showsEachPictureOnceOnARoad() {
        // Donostia lists the Basque Government's GI-20 cameras again, one of them twice. Bizkaia
        // gives one picture to a camera on the A-8 and another on the BI-631: one on each road.
        URI bothMiraflores = URI.create("http://www.bizkaimove.com/camaras/cam60.jpg");
        given(feed.fetchAll())
                .willReturn(List.of(
                        pasaia("7:10", "7"),
                        pasaia("1:43", "1"),
                        pasaia("7:5", "7"),
                        miraflores("2:13", "A-8", bothMiraflores),
                        miraflores("2:106", "BI-631", bothMiraflores)));

        assertThat(ingestion.refresh()).isEqualTo(3);

        assertThat(storedIds()).containsExactly("1:43", "2:106", "2:13");
    }

    @Test
    void removesCamerasThePublisherNoLongerLists() {
        given(feed.fetchAll())
                .willReturn(List.of(kukularra(IMAGE), nanclares()))
                .willReturn(List.of(nanclares()));
        ingestion.refresh();

        ingestion.refresh();

        assertThat(storedIds()).containsExactly("1:60");
    }

    @Test
    void listsTheCamerasOfARoadAsGeoJson() {
        given(feed.fetchAll()).willReturn(List.of(kukularra(IMAGE), nanclares()));
        ingestion.refresh();

        assertThat(mvc.get().uri("/api/v1/cameras?road=bi637"))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat().extractingPath("$.features[*].id").isEqualTo(List.of("2:77"));
                    json.assertThat()
                            .extractingPath("$.features[0].properties.km")
                            .isEqualTo(8.5);
                    json.assertThat()
                            .extractingPath("$.features[0].geometry.type")
                            .isEqualTo("Point");
                });
    }

    @Test
    void listsTheCamerasWithinATownsLimits() {
        given(feed.fetchAll()).willReturn(List.of(kukularra(IMAGE), nanclares()));
        ingestion.refresh();
        // Barakaldo, as a rectangle round the Kukularra junction; Nanclares is forty kilometres south.
        var wgs84 = new GeometryFactory(new PrecisionModel(), 4326);
        var ground = wgs84.createMultiPolygon(new Polygon[] {
            wgs84.createPolygon(new Coordinate[] {
                new Coordinate(-3.00, 43.28),
                new Coordinate(-2.94, 43.28),
                new Coordinate(-2.94, 43.32),
                new Coordinate(-3.00, 43.32),
                new Coordinate(-3.00, 43.28)
            })
        });
        given(townAreas.find("barakaldo"))
                .willReturn(Optional.of(new Town("barakaldo", "Barakaldo", List.of(), Province.BIZKAIA)));
        given(townAreas.area("barakaldo")).willReturn(Optional.of(ground));

        assertThat(mvc.get().uri("/api/v1/cameras?town=barakaldo"))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$.features[*].id")
                .isEqualTo(List.of("2:77"));
        // With the road's filter as well: the two combine.
        assertThat(mvc.get().uri("/api/v1/cameras?town=barakaldo&road=a-1"))
                .bodyJson()
                .extractingPath("$.features.length()")
                .isEqualTo(0);
        assertThat(mvc.get().uri("/api/v1/cameras?town=atlantis"))
                .hasStatus(HttpStatus.NOT_FOUND)
                .bodyJson()
                .extractingPath("$.title")
                .isEqualTo("Town not found");

        // A province's cameras are those within the ground of its towns, under any of its names.
        given(townAreas.area(Province.BIZKAIA)).willReturn(Optional.of(ground));
        assertThat(mvc.get().uri("/api/v1/cameras?province=vizcaya"))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$.features[*].id")
                .isEqualTo(List.of("2:77"));
        assertThat(mvc.get().uri("/api/v1/cameras?province=navarra"))
                .hasStatus(HttpStatus.NOT_FOUND)
                .bodyJson()
                .extractingPath("$.title")
                .isEqualTo("Province not found");
    }

    @Test
    void summarisesEachRoadForTheCatalogue() {
        given(feed.fetchAll()).willReturn(List.of(kukularra(IMAGE), nanclares()));
        ingestion.refresh();

        assertThat(byRoad.summarize())
                .containsExactlyInAnyOrder(
                        new RoadCameras(RoadCode.valueOf("BI-637"), 1, 8.5, 8.5),
                        new RoadCameras(RoadCode.valueOf("A-1"), 1, 341.5, 341.5));
        assertThat(byRoad.positions())
                .extracting(CameraPosition::road, CameraPosition::km)
                .containsExactly(tuple(RoadCode.valueOf("A-1"), 341.5), tuple(RoadCode.valueOf("BI-637"), 8.5));
    }

    @Test
    void boundsTheCamerasOfARoadThatHaveAPosition() {
        given(feed.fetchAll()).willReturn(List.of(kukularra(IMAGE), nanclares(), abetxukoPublishedNearParis()));
        ingestion.refresh();

        // Abetxuko, on the A-1 too, lost its position: only Nanclares counts.
        assertThat(byRoad.extent(RoadCode.valueOf("A-1"))).contains(new Envelope(-2.7812, -2.7812, 42.8182, 42.8182));
        assertThat(byRoad.extent(RoadCode.valueOf("AP-68"))).isEmpty();
    }

    @Test
    void servesTheLatestSnapshotThroughTheApiAndCachesIt() {
        publisher.stubFor(get("/camaras/cam1.jpg")
                .willReturn(aResponse().withHeader("Content-Type", "image/jpeg").withBody(JPEG)));
        given(feed.fetchAll()).willReturn(List.of(kukularra(URI.create(publisher.baseUrl() + "/camaras/cam1.jpg"))));
        ingestion.refresh();

        assertThat(mvc.get().uri("/api/v1/cameras/2:77/image"))
                .hasStatusOk()
                .hasContentType("image/jpeg")
                .hasHeader("Cache-Control", "max-age=60, public")
                .body()
                .isEqualTo(JPEG);
        assertThat(mvc.get().uri("/api/v1/cameras/2:77/image")).hasStatusOk();
        publisher.verify(1, getRequestedFor(urlPathEqualTo("/camaras/cam1.jpg")));
    }

    @Test
    void downloadsASnapshotOnceHoweverManyAskForItAtOnce() throws Exception {
        // Slow enough for every request to arrive before the first download ends.
        publisher.stubFor(get("/camaras/cam1.jpg")
                .willReturn(aResponse()
                        .withHeader("Content-Type", "image/jpeg")
                        .withBody(JPEG)
                        .withFixedDelay(400)));
        given(feed.fetchAll()).willReturn(List.of(kukularra(URI.create(publisher.baseUrl() + "/camaras/cam1.jpg"))));
        ingestion.refresh();

        List<Integer> statuses;
        try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {
            var answers = IntStream.range(0, 8)
                    .mapToObj(i -> executor.submit(() -> mvc.get()
                            .uri("/api/v1/cameras/2:77/image")
                            .exchange()
                            .getResponse()
                            .getStatus()))
                    .toList();
            statuses = new ArrayList<>();
            for (var answer : answers) {
                statuses.add(answer.get(10, TimeUnit.SECONDS));
            }
        }

        assertThat(statuses).hasSize(8).containsOnly(200);
        publisher.verify(1, getRequestedFor(urlPathEqualTo("/camaras/cam1.jpg")));
    }

    @Test
    void learnsWhenEachCameraLastPublishedASnapshotAndSaysSo() {
        // Only asked for the headers: no image is downloaded.
        publisher.stubFor(any(urlPathEqualTo("/camaras/cam1.jpg"))
                .willReturn(aResponse()
                        .withHeader("Content-Type", "image/jpeg")
                        .withHeader("Last-Modified", "Thu, 17 Dec 2026 09:28:08 GMT")));
        given(feed.fetchAll()).willReturn(List.of(kukularra(URI.create(publisher.baseUrl() + "/camaras/cam1.jpg"))));
        ingestion.refresh();

        snapshots.check();

        assertThat(mvc.get().uri("/api/v1/cameras?road=bi637"))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$.features[0].properties.imageAt")
                .isEqualTo("2026-12-17T09:28:08Z");
        publisher.verify(0, getRequestedFor(urlPathEqualTo("/camaras/cam1.jpg")));
    }

    @Test
    void neverTakesASnapshotTimeBack() {
        given(feed.fetchAll()).willReturn(List.of(kukularra(IMAGE)));
        ingestion.refresh();

        snapshots.record("2:77", Instant.parse("2026-12-17T09:28:08Z"));
        snapshots.record("2:77", Instant.parse("2026-12-17T09:24:08Z"));

        assertThat(imageAt("2:77")).isEqualTo(Instant.parse("2026-12-17T09:28:08Z"));
    }

    @Test
    void leavesOutOfTheCatalogueTheCamerasThatStoppedPublishing() {
        given(feed.fetchAll()).willReturn(List.of(kukularra(IMAGE), nanclares()));
        ingestion.refresh();

        // The Leioa tunnel cameras' snapshots are from 2020.
        snapshots.record("2:77", Instant.parse("2020-06-01T10:00:00Z"));

        assertThat(byRoad.summarize())
                .containsExactlyInAnyOrder(
                        new RoadCameras(RoadCode.valueOf("BI-637"), 0, 8.5, 8.5),
                        new RoadCameras(RoadCode.valueOf("A-1"), 1, 341.5, 341.5));
    }

    @Test
    void fetchesANewerSnapshotAsSoonAsItIsKnownOf() {
        publisher.stubFor(get("/camaras/cam1.jpg")
                .willReturn(aResponse()
                        .withHeader("Content-Type", "image/jpeg")
                        .withHeader("Last-Modified", "Thu, 17 Dec 2026 09:28:08 GMT")
                        .withBody(JPEG)));
        given(feed.fetchAll()).willReturn(List.of(kukularra(URI.create(publisher.baseUrl() + "/camaras/cam1.jpg"))));
        ingestion.refresh();

        assertThat(mvc.get().uri("/api/v1/cameras/2:77/image"))
                .hasStatusOk()
                .hasHeader("Last-Modified", "Thu, 17 Dec 2026 09:28:08 GMT");
        assertThat(mvc.get().uri("/api/v1/cameras/2:77/image?at=1797499688")).hasStatusOk();
        publisher.verify(1, getRequestedFor(urlPathEqualTo("/camaras/cam1.jpg")));

        // The camera publishes again, and the next check learns of it: long before what is kept runs out.
        snapshots.record("2:77", Instant.parse("2026-12-17T09:32:08Z"));

        assertThat(mvc.get().uri("/api/v1/cameras/2:77/image")).hasStatusOk();
        publisher.verify(2, getRequestedFor(urlPathEqualTo("/camaras/cam1.jpg")));
    }

    @Test
    void keepsTheSnapshotACameraIsKnownToHaveForTenMinutesHoweverOftenItIsAskedFor() {
        publisher.stubFor(get("/camaras/cam1.jpg")
                .willReturn(aResponse()
                        .withHeader("Content-Type", "image/jpeg")
                        .withHeader("Last-Modified", "Thu, 17 Dec 2026 09:28:08 GMT")
                        .withBody(JPEG)));
        given(feed.fetchAll()).willReturn(List.of(kukularra(URI.create(publisher.baseUrl() + "/camaras/cam1.jpg"))));
        ingestion.refresh();
        snapshots.record("2:77", Instant.parse("2026-12-17T09:28:08Z"));

        assertThat(mvc.get().uri("/api/v1/cameras/2:77/image")).hasStatusOk();
        pass(Duration.ofMinutes(9));
        assertThat(mvc.get().uri("/api/v1/cameras/2:77/image")).hasStatusOk();
        publisher.verify(1, getRequestedFor(urlPathEqualTo("/camaras/cam1.jpg")));

        // Eleven minutes after it was fetched, two after it was last asked for.
        pass(Duration.ofMinutes(2));
        assertThat(mvc.get().uri("/api/v1/cameras/2:77/image")).hasStatusOk();
        publisher.verify(2, getRequestedFor(urlPathEqualTo("/camaras/cam1.jpg")));
    }

    @Test
    void keepsForAMinuteAnImageOfACameraWhoseSnapshotTimeIsNotKnown() {
        publisher.stubFor(get("/camaras/cam1.jpg")
                .willReturn(aResponse().withHeader("Content-Type", "image/jpeg").withBody(JPEG)));
        given(feed.fetchAll()).willReturn(List.of(kukularra(URI.create(publisher.baseUrl() + "/camaras/cam1.jpg"))));
        ingestion.refresh();

        assertThat(mvc.get().uri("/api/v1/cameras/2:77/image")).hasStatusOk();
        pass(Duration.ofSeconds(59));
        assertThat(mvc.get().uri("/api/v1/cameras/2:77/image")).hasStatusOk();
        publisher.verify(1, getRequestedFor(urlPathEqualTo("/camaras/cam1.jpg")));

        pass(Duration.ofSeconds(2));
        assertThat(mvc.get().uri("/api/v1/cameras/2:77/image")).hasStatusOk();
        publisher.verify(2, getRequestedFor(urlPathEqualTo("/camaras/cam1.jpg")));
    }

    @Test
    void keepsForAMinuteAnImageOlderThanTheSnapshotAskedFor() {
        // One of the publisher's servers still has the snapshot before the one the check learnt of.
        publisher.stubFor(get("/camaras/cam1.jpg")
                .willReturn(aResponse()
                        .withHeader("Content-Type", "image/jpeg")
                        .withHeader("Last-Modified", "Thu, 17 Dec 2026 09:28:08 GMT")
                        .withBody(JPEG)));
        given(feed.fetchAll()).willReturn(List.of(kukularra(URI.create(publisher.baseUrl() + "/camaras/cam1.jpg"))));
        ingestion.refresh();
        snapshots.record("2:77", Instant.parse("2026-12-17T09:32:08Z"));

        assertThat(mvc.get().uri("/api/v1/cameras/2:77/image")).hasStatusOk();
        pass(Duration.ofSeconds(61));
        assertThat(mvc.get().uri("/api/v1/cameras/2:77/image")).hasStatusOk();
        publisher.verify(2, getRequestedFor(urlPathEqualTo("/camaras/cam1.jpg")));
    }

    @Test
    void reportsUnknownCamerasAndPublishersThatFail() {
        publisher.stubFor(get("/camaras/broken.jpg").willReturn(aResponse().withStatus(500)));
        given(feed.fetchAll()).willReturn(List.of(kukularra(URI.create(publisher.baseUrl() + "/camaras/broken.jpg"))));
        ingestion.refresh();

        assertThat(mvc.get().uri("/api/v1/cameras/2:77/image")).hasStatus(HttpStatus.BAD_GATEWAY);
        assertThat(mvc.get().uri("/api/v1/cameras/9:999/image")).hasStatus(HttpStatus.NOT_FOUND);
    }

    private static void pass(Duration time) {
        CACHE_TIME.addAndGet(time.toNanos());
    }

    private Instant imageAt(String id) {
        return jdbc.sql("SELECT image_at FROM camera WHERE id = :id")
                .param("id", id)
                .query((rs, row) -> rs.getTimestamp(1).toInstant())
                .single();
    }

    private List<String> storedIds() {
        return jdbc.sql("SELECT id FROM camera ORDER BY id").query(String.class).list();
    }

    private double[] position(String id) {
        return jdbc.sql("SELECT ST_X(location), ST_Y(location) FROM camera WHERE id = :id")
                .param("id", id)
                .query((rs, row) -> new double[] {rs.getDouble(1), rs.getDouble(2)})
                .single();
    }

    private static FeedCamera kukularra(URI image) {
        return new FeedCamera(
                "2:77",
                "2",
                "CCTV 300 - Cámara DOMO nudo Kukularra",
                RoadCode.valueOf("BI-637"),
                new KilometrePoint(8.5),
                "Kurtzes",
                image,
                new FeedPosition(503178.8, 4794665.86, FeedPosition.ETRS89_UTM_30N));
    }

    private static FeedCamera kukularraWithoutImage() {
        return new FeedCamera(
                "2:78",
                "2",
                "CCTV 301",
                RoadCode.valueOf("BI-637"),
                new KilometrePoint(9),
                null,
                null,
                new FeedPosition(503300, 4794700, FeedPosition.ETRS89_UTM_30N));
    }

    private static FeedCamera pasaia(String id, String source) {
        return new FeedCamera(
                id,
                source,
                "Pasaia 1",
                RoadCode.valueOf("GI-20"),
                new KilometrePoint(5),
                null,
                URI.create("https://apps.trafikoa.euskadi.eus/static/files/tr/camaras/804.jpg"),
                new FeedPosition(-1.9379, 43.31069, FeedPosition.WGS84));
    }

    private static FeedCamera miraflores(String id, String road, URI image) {
        return new FeedCamera(
                id,
                "2",
                "Miraflores",
                RoadCode.valueOf(road),
                new KilometrePoint(1),
                null,
                image,
                new FeedPosition(-2.92, 43.245, FeedPosition.WGS84));
    }

    private static FeedCamera bizkaia(String id, String name, double lon, double lat) {
        return new FeedCamera(
                id,
                "2",
                name,
                RoadCode.valueOf("AP-8"),
                new KilometrePoint(78),
                null,
                URI.create("http://www.bizkaimove.com/camaras/" + id.substring(2) + ".jpg"),
                new FeedPosition(lon, lat, FeedPosition.WGS84));
    }

    private static FeedCamera nanclares() {
        return new FeedCamera(
                "1:60",
                "1",
                "Nanclares 1",
                RoadCode.valueOf("A-1"),
                new KilometrePoint(341.5),
                null,
                URI.create("https://apps.trafikoa.euskadi.eus/static/files/tr/camaras/102.jpg"),
                new FeedPosition(-2.7812, 42.8182, FeedPosition.WGS84));
    }

    /** Published at latitude 48.88 instead of 42.88. */
    private static FeedCamera abetxukoPublishedNearParis() {
        return new FeedCamera(
                "1:128",
                "1",
                "Abetxuko-Irun (2)",
                RoadCode.valueOf("A-1"),
                new KilometrePoint(353.5),
                null,
                URI.create("https://apps.trafikoa.euskadi.eus/static/files/tr/camaras/128.jpg"),
                new FeedPosition(-2.677959, 48.87984, FeedPosition.WGS84));
    }

    /** A Bilbao city camera: no road, and an image that no longer exists. */
    private static FeedCamera plazaMoyua() {
        return new FeedCamera(
                "5:10",
                "5",
                "Plaza Moyúa",
                null,
                null,
                null,
                URI.create("https://www.bilbao.eus/camarastrafico/codec0010/snap_c1.jpg"),
                new FeedPosition(-2.9253, 43.2627, FeedPosition.WGS84));
    }
}
