package com.asierortiz.bidean.feeds;

import static com.github.tomakehurst.wiremock.client.WireMock.aResponse;
import static com.github.tomakehurst.wiremock.client.WireMock.equalTo;
import static com.github.tomakehurst.wiremock.client.WireMock.get;
import static com.github.tomakehurst.wiremock.client.WireMock.getRequestedFor;
import static com.github.tomakehurst.wiremock.client.WireMock.urlPathEqualTo;
import static com.github.tomakehurst.wiremock.client.WireMock.urlPathMatching;
import static com.github.tomakehurst.wiremock.core.WireMockConfiguration.wireMockConfig;
import static com.github.tomakehurst.wiremock.stubbing.Scenario.STARTED;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.assertj.core.api.Assertions.tuple;
import static org.assertj.core.api.Assertions.within;

import com.asierortiz.bidean.TestcontainersConfiguration;
import com.asierortiz.bidean.shared.RoadCode;
import com.github.tomakehurst.wiremock.WireMockServer;
import java.io.IOException;
import java.time.Instant;
import java.util.List;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;

/** The feed clients over real HTTP, against WireMock serving responses recorded from the real feeds. */
@ApplicationModuleTest
@Import(TestcontainersConfiguration.class)
class FeedsIntegrationTests {

    /**
     * Started by hand rather than through WireMock's JUnit extension: the Spring context, which needs
     * the server's URL, is created before the extension's own callbacks run.
     */
    static final WireMockServer feeds = new WireMockServer(wireMockConfig().dynamicPort());

    static {
        feeds.start();
    }

    @AfterAll
    static void stopWireMock() {
        feeds.stop();
    }

    @DynamicPropertySource
    static void pointClientsAtWireMock(DynamicPropertyRegistry registry) {
        registry.add("spring.http.serviceclient.datex.base-url", () -> feeds.baseUrl() + "/datex2/dt-gv");
        registry.add("spring.http.serviceclient.euskadi.base-url", () -> feeds.baseUrl() + "/traffic/v1.0");
        registry.add("spring.http.serviceclient.overpass.base-url", () -> feeds.baseUrl() + "/api");
        registry.add("bidean.feeds.overpass.retry-delay", () -> "10ms");
        registry.add("spring.http.serviceclient.router.base-url", () -> feeds.baseUrl() + "/router");
        registry.add("spring.http.serviceclient.euskalmet.base-url", feeds::baseUrl);
        registry.add("bidean.feeds.euskalmet.private-key-file", () -> EUSKALMET_KEY.toString());
        registry.add("bidean.feeds.euskalmet.login-id", () -> "0xfingerprint");
    }

    /** A key made for the tests, in a file as the service's would be: none is kept in the repository. */
    static final java.nio.file.Path EUSKALMET_KEY = euskalmetKey();

    private static java.nio.file.Path euskalmetKey() {
        try {
            java.security.KeyPairGenerator generator = java.security.KeyPairGenerator.getInstance("RSA");
            generator.initialize(2048);
            java.nio.file.Path file = java.nio.file.Files.createTempFile("euskalmet", ".pem");
            file.toFile().deleteOnExit();
            java.nio.file.Files.writeString(
                    file,
                    "-----BEGIN PRIVATE KEY-----\n"
                            + java.util.Base64.getMimeEncoder()
                                    .encodeToString(generator
                                            .generateKeyPair()
                                            .getPrivate()
                                            .getEncoded())
                            + "\n-----END PRIVATE KEY-----\n");
            return file;
        } catch (java.security.GeneralSecurityException | IOException e) {
            throw new IllegalStateException(e);
        }
    }

    @Autowired
    DatexFeed datex;

    @Autowired
    CameraFeed cameras;

    @Autowired
    IncidenceFeed incidences;

    @Autowired
    RoadCourseFeed courses;

    @Autowired
    TownFeed towns;

    @Autowired
    WeatherWarningFeed warnings;

    @Autowired
    RouteFeed routes;

    @Autowired
    OpenStreetMapImports osmImports;

    @Autowired
    FeedHealth health;

    @Autowired
    JdbcClient jdbc;

    @BeforeEach
    void startFresh() {
        feeds.resetAll();
        jdbc.sql("DELETE FROM feed_status").update();
    }

    @Test
    void readsTheDatexPublicationAndRecordsItsTime() throws IOException {
        feeds.stubFor(get("/datex2/dt-gv/SituationPublication/all/content.xml")
                .willReturn(aResponse()
                        .withHeader("Content-Type", "text/xml")
                        .withBody(fixture("datex/situation-publication.xml"))));

        DatexSnapshot snapshot = datex.fetch();

        assertThat(snapshot.situations()).hasSize(7);
        assertThat(publishedAt("DATEX_SITUATIONS")).isEqualTo(Instant.parse("2026-12-12T23:48:38.633Z"));
        feeds.verify(getRequestedFor(urlPathEqualTo("/datex2/dt-gv/SituationPublication/all/content.xml"))
                .withHeader("User-Agent", equalTo("Bidean")));
    }

    @Test
    void readsEveryWayOfARoadFromOpenStreetMap() throws IOException {
        feeds.stubFor(get(urlPathEqualTo("/api/interpreter"))
                .inScenario("overpass")
                .whenScenarioStateIs(STARTED)
                .willReturn(aResponse().withStatus(504).withBody("The server is probably too busy"))
                .willSetStateTo("rested"));
        feeds.stubFor(get(urlPathEqualTo("/api/interpreter"))
                .inScenario("overpass")
                .whenScenarioStateIs("rested")
                .willReturn(aResponse()
                        .withHeader("Content-Type", "application/json")
                        .withBody(fixture("osm/overpass-roads.json"))));

        List<FeedRoadWay> ways = courses.ways();

        // Spellings normalised, a way shared by two roads given to both, a way without geometry and a
        // milestone left out; the busy server asked again.
        assertThat(ways)
                .extracting(way -> way.road().value() + "/" + way.way())
                .containsExactly("AP-68/101", "AP-68/102", "N-1/103", "A-15/103");
        assertThat(ways.getFirst().line().getSRID()).isEqualTo(4326);
        assertThat(ways.getFirst().line().getCoordinateN(0).x).isEqualTo(-2.9);
        feeds.verify(
                2,
                getRequestedFor(urlPathEqualTo("/api/interpreter"))
                        .withQueryParam("data", com.github.tomakehurst.wiremock.client.WireMock.containing("ES-PV"))
                        .withHeader("User-Agent", equalTo("Bidean")));
    }

    @Test
    void readsTheBasqueMunicipalitiesOfOpenStreetMapWithTheirGround() throws IOException {
        feeds.stubFor(get(urlPathEqualTo("/api/interpreter"))
                .withQueryParam("data", com.github.tomakehurst.wiremock.client.WireMock.containing("admin_level"))
                .willReturn(aResponse()
                        .withHeader("Content-Type", "application/json")
                        .withBody(fixture("osm/overpass-towns.json"))));

        List<FeedTown> found = towns.towns();

        // Treviño, of Burgos, a limit that does not close and a stray way are left out.
        assertThat(found).extracting(FeedTown::name).containsExactly("Arrasate/Mondragón", "Legutio");
        FeedTown arrasate = found.getFirst();
        assertThat(arrasate.ineCode()).isEqualTo("20055");
        // Its Spanish and Basque names; the Russian one is nobody's here.
        assertThat(arrasate.otherNames()).containsExactly("Mondragón", "Arrasate");
        assertThat(arrasate.population()).isEqualTo(22411);
        assertThat(arrasate.area().getSRID()).isEqualTo(4326);
        assertThat(arrasate.area().getArea()).isCloseTo(0.2 * 0.1, org.assertj.core.api.Assertions.within(1e-9));

        FeedTown legutio = found.getLast();
        // The name it had comes twice in the tags and once here; a population that is no number is none.
        assertThat(legutio.otherNames()).containsExactly("Legutiano", "Villarreal de Álava");
        assertThat(legutio.population()).isNull();
        // Two stretches of ground, the larger with another town's inside it.
        assertThat(legutio.area().getNumGeometries()).isEqualTo(2);
        assertThat(legutio.area().getArea())
                .isCloseTo(0.2 * 0.1 - 0.04 * 0.02 + 0.01 * 0.01, org.assertj.core.api.Assertions.within(1e-9));
        feeds.verify(getRequestedFor(urlPathEqualTo("/api/interpreter"))
                .withQueryParam("data", com.github.tomakehurst.wiremock.client.WireMock.containing("ine:municipio"))
                .withHeader("User-Agent", equalTo("Bidean")));
    }

    @Test
    void readsThePlacesOfOpenStreetMapByTheNamesTheFeedsUse() throws IOException {
        feeds.stubFor(get(urlPathEqualTo("/api/interpreter"))
                .withQueryParam("data", com.github.tomakehurst.wiremock.client.WireMock.containing("place"))
                .willReturn(aResponse()
                        .withHeader("Content-Type", "application/json")
                        .withBody(fixture("osm/overpass-places.json"))));

        List<FeedPlace> places = courses.places();

        // The slash of a bilingual name unspaced; a dwelling, a block of houses and a place without a
        // name left out. The districts of a city come with the places of their own.
        assertThat(places)
                .extracting(place -> place.name() + "/" + place.kind())
                .containsExactly(
                        "Arrasate/Mondragón/TOWN",
                        "Leza/VILLAGE",
                        "Gardelegi/HAMLET",
                        "Zaramaga/SUBURB",
                        "Lakua/QUARTER",
                        "Abusu/La Peña/NEIGHBOURHOOD",
                        "Zazpikaleak/NEIGHBOURHOOD",
                        // And what is driven to: an airport with a code for passengers' flights, the
                        // hospitals, and a university and industrial land large enough to be a campus and
                        // an estate. Not the airfield without a code, the faculty or the workshop.
                        "Bilboko aireportua/AIRPORT",
                        "Zumarragako Ospitalea/HOSPITAL",
                        "Gurutzetako Unibertsitate Ospitalea/HOSPITAL",
                        "EHU Leioa-Erandio/CAMPUS",
                        "Jundiz/INDUSTRIAL");
        assertThat(places.getFirst().location().getX()).isEqualTo(-2.4898);
        // What else each is called, in Spanish or Basque or among its neighbours: not in French, and
        // not the name it goes by again. Several of one tag are parted by semicolons.
        assertThat(places.getFirst().otherNames()).containsExactly("Mondragón", "Arrasate");
        assertThat(places.get(6).otherNames())
                .containsExactly("Zazpi Kaleak", "Alde Zaharra", "Las Siete Calles", "Casco Viejo");
        assertThat(places.get(1).otherNames()).isEmpty();
        assertThat(places.getLast().otherNames()).containsExactly("Jundizko industrialdea", "Polígono de Júndiz");
        // An airport is where its terminal is, the larger of the two within its grounds, and not in the
        // middle of its runway; a hospital mapped as a point, there; anything else in the middle of
        // the box it lies within.
        assertThat(places.get(7).location().getX()).isCloseTo(-2.9060, within(1e-9));
        assertThat(places.get(7).location().getY()).isCloseTo(43.3040, within(1e-9));
        assertThat(places.get(8).location().getX()).isEqualTo(-2.3150);
        assertThat(places.get(8).location().getY()).isEqualTo(43.0940);
        assertThat(places.get(9).location().getX()).isCloseTo(-2.9840, within(1e-9));
        assertThat(places.get(9).location().getY()).isCloseTo(43.2825, within(1e-9));
        feeds.verify(getRequestedFor(urlPathEqualTo("/api/interpreter"))
                .withQueryParam(
                        "data",
                        com.github.tomakehurst.wiremock.client.WireMock.containing(
                                "city|town|village|hamlet|suburb|quarter|neighbourhood")));
    }

    @Test
    void retriesWhenTheFeedFailsForAMoment() throws IOException {
        feeds.stubFor(get("/datex2/dt-gv/SituationPublication/all/content.xml")
                .inScenario("flaky CDN")
                .whenScenarioStateIs(STARTED)
                .willReturn(aResponse().withStatus(503))
                .willSetStateTo("recovered"));
        feeds.stubFor(get("/datex2/dt-gv/SituationPublication/all/content.xml")
                .inScenario("flaky CDN")
                .whenScenarioStateIs("recovered")
                .willReturn(aResponse()
                        .withHeader("Content-Type", "text/xml")
                        .withBody(fixture("datex/situation-publication.xml"))));

        assertThat(datex.fetch().situations()).hasSize(7);
        feeds.verify(2, getRequestedFor(urlPathEqualTo("/datex2/dt-gv/SituationPublication/all/content.xml")));
    }

    @Test
    void givesUpAfterTheRetriesAndRemembersTheFailure() {
        feeds.stubFor(get("/datex2/dt-gv/SituationPublication/all/content.xml")
                .willReturn(aResponse().withStatus(503)));

        assertThatExceptionOfType(FeedUnavailableException.class).isThrownBy(datex::fetch);
        feeds.verify(4, getRequestedFor(urlPathEqualTo("/datex2/dt-gv/SituationPublication/all/content.xml")));
        assertThat(jdbc.sql("SELECT consecutive_failures FROM feed_status WHERE feed = 'DATEX_SITUATIONS'")
                        .query(Integer.class)
                        .single())
                .isEqualTo(1);
    }

    @Test
    void readsEveryPageOfCamerasAndKeepsTheirCoordinateSystem() throws IOException {
        feeds.stubFor(get(urlPathEqualTo("/traffic/v1.0/cameras"))
                .withQueryParam("_page", equalTo("1"))
                .willReturn(json(fixture("euskadi/cameras-projected-coordinates.json")
                        .replace("\"totalPages\":25", "\"totalPages\":2"))));
        feeds.stubFor(get(urlPathEqualTo("/traffic/v1.0/cameras"))
                .withQueryParam("_page", equalTo("2"))
                .willReturn(json(
                        fixture("euskadi/cameras-mixed-urls.json").replace("\"totalPages\":25", "\"totalPages\":2"))));

        List<FeedCamera> found = cameras.fetchAll();

        assertThat(found).hasSize(40);
        FeedCamera kukularra = found.stream()
                .filter(camera -> camera.id().equals("2:77"))
                .findFirst()
                .orElseThrow();
        assertThat(kukularra.position()).isEqualTo(new FeedPosition(503178.8, 4794665.86, FeedPosition.ETRS89_UTM_30N));
        assertThat(kukularra.road()).hasToString("BI-637");
        assertThat(kukularra.km()).isNotNull();
        assertThat(kukularra.km().km()).isEqualTo(8.5);
        assertThat(kukularra.imageUrl()).hasToString("http://www.bizkaimove.com/camaras/cam1.jpg");
        assertThat(found)
                .filteredOn(camera -> camera.sourceId().equals("5"))
                .allSatisfy(camera -> assertThat(camera.position().srid()).isEqualTo(FeedPosition.WGS84));
        // Donostia publishes relative paths with no host: no usable image.
        assertThat(found)
                .filteredOn(camera -> camera.sourceId().equals("7"))
                .anySatisfy(camera -> assertThat(camera.imageUrl()).isNull());
    }

    @Test
    void readsADayOfTheIncidentHistoryByPage() throws IOException {
        feeds.stubFor(get(urlPathEqualTo("/traffic/v1.0/incidences/byDate/2026/12/12"))
                .withQueryParam("_page", equalTo("1"))
                .willReturn(json(fixture("euskadi/incidences-road-events.json"))));

        FeedIncidencePage page = incidences.page(java.time.LocalDate.of(2026, 12, 12), 1);

        assertThat(page.totalPages()).isEqualTo(19);
        assertThat(page.incidences()).hasSize(20);
        FeedIncidence accident = page.incidences().stream()
                .filter(incidence -> incidence.id().equals("385805"))
                .findFirst()
                .orElseThrow();
        assertThat(accident.road()).hasToString("AP-68");
        assertThat(accident.startedAt()).isEqualTo(Instant.parse("2026-12-12T22:46:31Z"));
    }

    @Test
    void readsEuskalmetsWarningsZoneByZoneWithASignedToken() throws IOException {
        // Answers recorded from the service's demo server for 19 Oct 2022, the first of them turned into
        // a snow warning; in the charset the service answers in.
        String zone = "/euskalmet/alerts/zones/BIZKAIA_INTERIOR/forecast/at/2022/10/19";
        feeds.stubFor(get(com.github.tomakehurst.wiremock.client.WireMock.urlPathMatching(
                        "/euskalmet/alerts/zones/[A-Z_]+/forecast/at/2022/10/19"))
                .willReturn(latin1("[ ]")));
        feeds.stubFor(get(zone).willReturn(latin1(fixture("euskalmet/issued-bizkaia-interior.json"))));
        feeds.stubFor(get(zone + "/for/20221019").willReturn(latin1(fixture("euskalmet/forecast-snow.json"))));
        feeds.stubFor(get(zone + "/for/20221020")
                .willReturn(latin1(fixture("euskalmet/forecast-bizkaia-interior-20221020.json"))));
        feeds.stubFor(get(zone + "/for/20221021")
                .willReturn(latin1(fixture("euskalmet/forecast-bizkaia-interior-20221021.json"))));

        assertThat(warnings.configured()).isTrue();
        List<FeedWarningForecast> forecasts = warnings.issuedOn(java.time.LocalDate.of(2022, 10, 19));

        // The day each is for, in the Basque Country's time: the service gives its start in UTC.
        assertThat(forecasts)
                .extracting(FeedWarningForecast::zone, FeedWarningForecast::day, FeedWarningForecast::severity)
                .containsExactly(
                        org.assertj.core.groups.Tuple.tuple(
                                "BIZKAIA_INTERIOR", java.time.LocalDate.of(2022, 10, 19), "ORANGE"),
                        org.assertj.core.groups.Tuple.tuple(
                                "BIZKAIA_INTERIOR", java.time.LocalDate.of(2022, 10, 20), "YELLOW"),
                        org.assertj.core.groups.Tuple.tuple(
                                "BIZKAIA_INTERIOR", java.time.LocalDate.of(2022, 10, 21), "GREEN"));
        FeedWarningForecast snow = forecasts.getFirst();
        assertThat(snow.items())
                .extracting(FeedWarningForecast.Item::cause)
                .containsExactly("SNOW", "SEA_COAST_RISK_GALE");
        // Its own words, without the dash they open with, and with their accents.
        assertThat(snow.items().getFirst().spanish())
                .isEqualTo("Alerta Naranja por nieve desde las 06 hasta las 18 hora local. La cota de nieve bajará"
                        + " hasta los 400 m. Se esperan espesores de 10 cm a 700 m.");
        assertThat(snow.items().getFirst().basque()).startsWith("Alerta Laranja elurragatik");
        assertThat(forecasts.getLast().items()).isEmpty();
        assertThat(publishedAt("EUSKALMET_WARNINGS")).isEqualTo(Instant.parse("2022-10-19T15:03:16Z"));

        // Every zone on land was asked, each request with a token of three parts and the name Bidean goes by.
        for (String asked : List.of(
                "BIZKAIA_COAST", "BIZKAIA_INTERIOR", "GIPUZKOA_COAST", "GIPUZKOA_INTERIOR", "TRANSITION", "CORE")) {
            feeds.verify(getRequestedFor(urlPathEqualTo("/euskalmet/alerts/zones/" + asked + "/forecast/at/2022/10/19"))
                    .withHeader(
                            "Authorization",
                            com.github.tomakehurst.wiremock.client.WireMock.matching(
                                    "Bearer [\\w-]+\\.[\\w-]+\\.[\\w-]+"))
                    .withHeader("User-Agent", equalTo("Bidean")));
        }
        feeds.verify(
                0,
                getRequestedFor(com.github.tomakehurst.wiremock.client.WireMock.urlPathMatching(
                        "/euskalmet/alerts/zones/SEA/.*")));
    }

    @Test
    void remembersThatEuskalmetDidNotAnswer() {
        feeds.stubFor(get(com.github.tomakehurst.wiremock.client.WireMock.urlPathMatching("/euskalmet/.*"))
                .willReturn(aResponse().withStatus(403).withBody("{\"code\":\"NULL_JWT_BEARER\"}")));

        assertThatExceptionOfType(FeedUnavailableException.class)
                .isThrownBy(() -> warnings.issuedOn(java.time.LocalDate.of(2022, 10, 19)));

        assertThat(jdbc.sql("SELECT consecutive_failures FROM feed_status WHERE feed = 'EUSKALMET_WARNINGS'")
                        .query(Integer.class)
                        .single())
                .isEqualTo(1);
    }

    @Test
    void keepsHowEachImportFromOpenStreetMapWentWithTheFeedsHealth() {
        osmImports.succeeded(OpenStreetMapImports.Dataset.ROADS);
        osmImports.failed(
                OpenStreetMapImports.Dataset.TOWNS,
                new FeedUnavailableException("OpenStreetMap (Overpass) unavailable", null));
        osmImports.refused(
                OpenStreetMapImports.Dataset.TOWNS, "OpenStreetMap returned 1 municipalities where there were 252");

        assertThat(health.all())
                .filteredOn(state -> state.feed().startsWith("OSM_"))
                .extracting(FeedHealth.State::feed, FeedHealth.State::consecutiveFailures, FeedHealth.State::stale)
                .containsExactly(tuple("OSM_ROADS", 0, false), tuple("OSM_TOWNS", 2, true));
        assertThat(jdbc.sql("SELECT last_error FROM feed_status WHERE feed = 'OSM_TOWNS'")
                        .query(String.class)
                        .single())
                .isEqualTo("OpenStreetMap returned 1 municipalities where there were 252");
    }

    @Test
    void readsADriveFromTheRoutingEngineStretchByStretch() throws IOException {
        feeds.stubFor(get(urlPathMatching("/router/route/v1/driving/.*"))
                .willReturn(json(fixture("router/vitoria-gasteiz-amurrio.json"))));

        List<FeedRoute> found = routes.routes(point(-2.6727, 42.8467), point(-3.0003, 43.0522), false);

        assertThat(found).hasSize(1);
        FeedRoute route = found.getFirst();
        assertThat(route.metres()).isEqualTo(42434.1);
        assertThat(route.seconds()).isEqualTo(2404.6);
        assertThat(route.mapDate()).isEqualTo(java.time.LocalDate.of(2026, 12, 26));
        // The roads in the order they are driven, each once: the streets at both ends and the slip
        // roads between two roads carry no code.
        assertThat(route.steps().stream().flatMap(step -> step.roads().stream()).distinct())
                .extracting(RoadCode::value)
                .containsExactly("N-622", "AP-68", "A-624");
        assertThat(route.steps().stream()
                        .filter(FeedRoute.Step::toll)
                        .flatMap(step -> step.roads().stream())
                        .distinct())
                .extracting(RoadCode::value)
                .containsExactly("AP-68");
        // Each stretch ends where the next one starts, and they add up to the drive.
        for (int i = 1; i < route.steps().size(); i++) {
            assertThat(route.steps().get(i).from())
                    .isEqualTo(route.steps().get(i - 1).to());
        }
        assertThat(route.steps().stream().mapToDouble(FeedRoute.Step::metres).sum())
                .isCloseTo(route.metres(), within(1.0));
        assertThat(route.steps().getFirst().from().getX()).isEqualTo(-2.672649);
        // And each with the line it is driven along: the longest, along the N-622, of many points.
        FeedRoute.Step longest = route.steps().stream()
                .max(java.util.Comparator.comparingDouble(FeedRoute.Step::metres))
                .orElseThrow();
        assertThat(longest.roads()).extracting(RoadCode::value).containsExactly("N-622");
        assertThat(longest.path().getNumPoints()).isGreaterThan(100);
        assertThat(longest.path().getStartPoint().distance(longest.from())).isLessThan(1e-4);
        assertThat(longest.path().getEndPoint().distance(longest.to())).isLessThan(1e-4);

        // What it is asked: the two places, to a metre, and nothing of the engine's that is not read.
        var asked = feeds.findAll(getRequestedFor(urlPathMatching("/router/route/v1/driving/.*")));
        assertThat(asked).hasSize(1);
        assertThat(java.net.URLDecoder.decode(
                        asked.getFirst().getUrl().replaceAll("\\?.*", ""), java.nio.charset.StandardCharsets.UTF_8))
                .isEqualTo("/router/route/v1/driving/-2.67270,42.84670;-3.00030,43.05220");
        feeds.verify(getRequestedFor(urlPathMatching("/router/route/v1/driving/.*"))
                .withQueryParam("steps", equalTo("true"))
                .withQueryParam("overview", equalTo("false"))
                .withQueryParam("alternatives", equalTo("2"))
                .withoutQueryParam("exclude"));
    }

    @Test
    void readsEveryWayOfMakingADriveAndTheOldNationalRoadsByTheirNumber() throws IOException {
        feeds.stubFor(get(urlPathMatching("/router/route/v1/driving/.*"))
                .withQueryParam("exclude", equalTo("toll"))
                .willReturn(json(fixture("router/bilbao-donostia.json"))));
        feeds.stubFor(get(urlPathMatching("/router/route/v1/driving/-2.078.*"))
                .willReturn(json(fixture("router/tolosa-bilbao.json"))));

        // Off the toll roads is asked of the engine, which has two ways here.
        assertThat(routes.routes(point(-2.935, 43.263), point(-1.9812, 43.3183), true))
                .hasSize(2);
        // OpenStreetMap writes N-I on the old national road, which the feeds publish as the N-1, and
        // N-637 on the Txorierri corridor, which is the BI-30 here. Between the first two it goes
        // along the autovía from Beasain to Bergara, under whichever of its names is the page's.
        assertThat(routes.routes(point(-2.078, 43.135), point(-2.935, 43.263), false).getFirst().steps().stream()
                        .flatMap(step -> step.roads().stream())
                        .distinct())
                .extracting(RoadCode::value)
                .hasSize(6)
                .containsSubsequence("N-1", "AP-1", "AP-8", "BI-30", "BI-626")
                .doesNotContain("N-I", "N-637");
    }

    @Test
    void hasNoWayWhereTheEngineFindsNone() {
        feeds.stubFor(get(urlPathMatching("/router/route/v1/driving/.*"))
                .willReturn(json("{\"code\":\"NoRoute\",\"message\":\"No route found between points\"}")
                        .withStatus(400)));

        assertThat(routes.routes(point(-2.6727, 42.8467), point(-3.0003, 43.0522), false))
                .isEmpty();
    }

    @Test
    void saysThatTheRoutingEngineCannotBeAsked() {
        feeds.stubFor(get(urlPathMatching("/router/route/v1/driving/.*"))
                .willReturn(json("{\"code\":\"TooBig\",\"message\":\"Too many places\"}")
                        .withStatus(400)));
        assertThatExceptionOfType(FeedUnavailableException.class)
                .isThrownBy(() -> routes.routes(point(-2.6727, 42.8467), point(-3.0003, 43.0522), false));

        feeds.resetAll();
        feeds.stubFor(get(urlPathMatching("/router/route/v1/driving/.*"))
                .willReturn(aResponse().withStatus(503)));
        assertThatExceptionOfType(FeedUnavailableException.class)
                .isThrownBy(() -> routes.routes(point(-2.6727, 42.8467), point(-3.0003, 43.0522), false));
    }

    private static org.locationtech.jts.geom.Point point(double longitude, double latitude) {
        return new org.locationtech.jts.geom.GeometryFactory(new org.locationtech.jts.geom.PrecisionModel(), 4326)
                .createPoint(new org.locationtech.jts.geom.Coordinate(longitude, latitude));
    }

    private Instant publishedAt(String feed) {
        return jdbc.sql("SELECT published_at FROM feed_status WHERE feed = :feed")
                .param("feed", feed)
                .query(java.sql.Timestamp.class)
                .single()
                .toInstant();
    }

    private static String fixture(String path) throws IOException {
        return new ClassPathResource("fixtures/" + path).getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
    }

    /** As Euskalmet answers: JSON in ISO-8859-1, which it says in the header. */
    private static com.github.tomakehurst.wiremock.client.ResponseDefinitionBuilder latin1(String body) {
        return aResponse()
                .withHeader("Content-Type", "application/json;charset=ISO-8859-1")
                .withBody(body.getBytes(java.nio.charset.StandardCharsets.ISO_8859_1));
    }

    private static com.github.tomakehurst.wiremock.client.ResponseDefinitionBuilder json(String body) {
        return aResponse().withHeader("Content-Type", "application/json").withBody(body);
    }
}
