package com.asierortiz.bidean.incidents;

import static com.asierortiz.bidean.incidents.Situations.accident;
import static com.asierortiz.bidean.incidents.Situations.roadworksWithoutPosition;
import static com.asierortiz.bidean.incidents.Situations.snapshot;
import static com.asierortiz.bidean.incidents.Situations.worksAlongTheGi20;
import static com.asierortiz.bidean.incidents.Situations.worksOnAJunction;
import static com.asierortiz.bidean.incidents.Situations.worksOnAJunctionReadAsNoRoad;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.verifyNoMoreInteractions;

import com.asierortiz.bidean.TestcontainersConfiguration;
import com.asierortiz.bidean.cameras.CamerasByRoad;
import com.asierortiz.bidean.courses.RoadCourses;
import com.asierortiz.bidean.feeds.DatexFeed;
import com.asierortiz.bidean.history.KilometreAnchors;
import com.asierortiz.bidean.history.KilometreIndex;
import com.asierortiz.bidean.history.KilometreLocation;
import com.asierortiz.bidean.history.TownLocation;
import com.asierortiz.bidean.history.Towns;
import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.shared.TravelDirection;
import com.asierortiz.bidean.towns.Province;
import com.asierortiz.bidean.towns.Town;
import com.asierortiz.bidean.towns.TownAreas;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.PrecisionModel;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.cache.CacheManager;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.modulith.test.Scenario;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

/**
 * The incidents module on its own, against a real PostGIS: ingestion, the events it publishes and the
 * HTTP API. The feed is a mock; its own module is tested over HTTP elsewhere.
 */
@ApplicationModuleTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class IncidentsModuleTests {

    /** The ingestion skips publications that are not newer than the last one; every test moves time on. */
    static final AtomicLong publications = new AtomicLong();

    @MockitoBean
    DatexFeed feed;

    /** Knows nothing unless a test says so. */
    @MockitoBean
    KilometreIndex kilometres;

    @MockitoBean
    KilometreAnchors anchors;

    /** Knows no road's course unless a test says so. */
    @MockitoBean
    RoadCourses courses;

    @MockitoBean
    CamerasByRoad cameras;

    @MockitoBean
    Towns towns;

    /** Knows no town's ground or name unless a test says so. */
    @MockitoBean
    TownAreas townAreas;

    @Autowired
    TravelDirections directions;

    @Autowired
    LiveIncidentIngestion ingestion;

    @Autowired
    IncidentRepository incidents;

    @Autowired
    IncidentsByRoad byRoad;

    @Autowired
    IncidentsInForce inForce;

    @Autowired
    LiveIncidentSchedule schedule;

    @Autowired
    MockMvcTester mvc;

    @Autowired
    CacheManager caches;

    @BeforeEach
    void startEmpty() {
        incidents.deleteAll();
        directions.forget();
        caches.getCacheNames().forEach(name -> caches.getCache(name).clear());
    }

    @Test
    void publishesAnEventForEveryNewIncident(Scenario scenario) {
        given(feed.fetch()).willReturn(snapshot(nextPublication(), accident("GUID_1")));

        scenario.stimulate(() -> ingestion.ingest())
                .andWaitForEventOfType(IncidentOpened.class)
                .matching(event -> event.incidentId().equals("GUID_1"))
                .toArriveAndVerify(event -> {
                    assertThat(event.type()).isEqualTo(IncidentType.ACCIDENT);
                    assertThat(event.road()).hasToString("AP-68");
                    assertThat(event.kmFrom()).isEqualTo(30.0);
                });
        assertThat(incidents.findById("GUID_1"))
                .hasValueSatisfying(
                        incident -> assertThat(incident.geometry().getSRID()).isEqualTo(4326));
    }

    @Test
    void tellsWhereAnIncidentIsInTheWordsItsPagesUse(Scenario scenario) {
        // The feed writes the destination in capitals; the town it names goes by its own page's name.
        given(townAreas.named("BILBAO"))
                .willReturn(Optional.of(new Town("bilbao", "Bilbao", List.of(), Province.BIZKAIA)));
        given(townAreas.named("Zuia")).willReturn(Optional.of(new Town("zuia", "Zuia", List.of(), Province.ARABA)));
        given(feed.fetch()).willReturn(snapshot(nextPublication(), accident("GUID_60")));

        scenario.stimulate(() -> ingestion.ingest())
                .andWaitForEventOfType(IncidentOpened.class)
                .matching(event -> event.incidentId().equals("GUID_60"))
                .toArriveAndVerify(event -> {
                    assertThat(event.direction()).isEqualTo("BILBAO");
                    assertThat(event.towards()).isEqualTo("Bilbao");
                    assertThat(event.town()).isEqualTo("Zuia");
                });
    }

    @Test
    void tellsTheTownAnIncidentLiesInWhenTheFeedNamesNone(Scenario scenario) {
        // The race is published with its position and no municipality: where it lies says the town.
        given(townAreas.crossedBy(any()))
                .willReturn(List.of(new Town("zeberio", "Zeberio", List.of(), Province.BIZKAIA)));
        given(feed.fetch())
                .willReturn(snapshot(
                        nextPublication(),
                        Situations.eventStarting("GUID_61", Instant.now().minus(Duration.ofMinutes(5)))));

        scenario.stimulate(() -> ingestion.ingest())
                .andWaitForEventOfType(IncidentOpened.class)
                .matching(event -> event.incidentId().equals("GUID_61"))
                .toArriveAndVerify(event -> {
                    assertThat(event.town()).isEqualTo("Zeberio");
                    // A destination that is no municipality stays as the feed wrote it.
                    assertThat(event.towards()).isEqualTo("CASTILLO ELEJABEITIA");
                });
    }

    @Test
    void saysWhatIsInForceOnTheRoadsItIsAskedAbout() {
        given(feed.fetch())
                .willReturn(snapshot(
                        nextPublication(),
                        accident("GUID_62"),
                        Situations.eventNextWeek("GUID_63"),
                        worksAlongTheGi20("GUID_64")));
        ingestion.ingest();

        // The race on the BI-3513 has not begun, and nobody asked about the GI-20.
        assertThat(inForce.on(Set.of(RoadCode.valueOf("AP-68"), RoadCode.valueOf("BI-3513"))))
                .singleElement()
                .satisfies(incident -> {
                    assertThat(incident.incidentId()).isEqualTo("GUID_62");
                    assertThat(incident.kmFrom()).isEqualTo(30.0);
                    assertThat(incident.travelDirection()).isEqualTo(TravelDirection.UNKNOWN);
                });
        assertThat(inForce.on(Set.of())).isEmpty();
    }

    @Test
    void asksTheFeedWhenItIsTimeToAndNotAtEveryLookAtTheClock() {
        given(feed.fetch()).willReturn(snapshot(nextPublication(), accident("GUID_70")));

        // The clock is looked at every few seconds; the feed has just been asked.
        schedule.poll();
        schedule.poll();
        schedule.poll();

        verify(feed, times(1)).fetch();
        assertThat(incidents.findById("GUID_70")).isPresent();
    }

    @Test
    void clearsAnIncidentAfterTwoPublicationsWithoutIt(Scenario scenario) {
        Instant first = nextPublication();
        Instant firstMissing = nextPublication();
        given(feed.fetch())
                .willReturn(snapshot(first, accident("GUID_2")))
                .willReturn(snapshot(firstMissing))
                .willReturn(snapshot(nextPublication()));
        ingestion.ingest();
        ingestion.ingest();

        scenario.stimulate(() -> ingestion.ingest())
                .andWaitForEventOfType(IncidentCleared.class)
                .toArriveAndVerify(event -> {
                    assertThat(event.incidentId()).isEqualTo("GUID_2");
                    assertThat(event.clearedAt()).isEqualTo(firstMissing);
                    assertThat(event.duration()).isEqualTo(Duration.between(Situations.STARTED, firstMissing));
                });
        assertThat(incidents.findById("GUID_2"))
                .hasValueSatisfying(incident -> assertThat(incident.status()).isEqualTo(IncidentStatus.CLEARED));
    }

    @Test
    void skipsAPublicationItHasAlreadyApplied() {
        Instant published = nextPublication();
        given(feed.fetch()).willReturn(snapshot(published, accident("GUID_3")));

        assertThat(ingestion.ingest()).isPresent();
        assertThat(ingestion.ingest()).isEmpty();
    }

    @Test
    void servesActiveIncidentsAsGeoJson() {
        given(feed.fetch())
                .willReturn(snapshot(nextPublication(), accident("GUID_4"), roadworksWithoutPosition("GUID_5")));
        ingestion.ingest();

        assertThat(mvc.get().uri("/api/v1/incidents/active"))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat().extractingPath("$.type").isEqualTo("FeatureCollection");
                    json.assertThat().extractingPath("$.features.length()").isEqualTo(2);
                });
        assertThat(mvc.get().uri("/api/v1/incidents/GUID_4"))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat().extractingPath("$.geometry.type").isEqualTo("Point");
                    json.assertThat()
                            .extractingPath("$.geometry.coordinates")
                            .isEqualTo(java.util.List.of(-2.8997, 43.0085));
                    json.assertThat().extractingPath("$.properties.road").isEqualTo("AP-68");
                    json.assertThat().extractingPath("$.properties.kmFrom").isEqualTo(30.0);
                    json.assertThat().extractingPath("$.properties.status").isEqualTo("ACTIVE");
                });
        assertThat(mvc.get().uri("/api/v1/incidents/GUID_5"))
                .bodyJson()
                .extractingPath("$.geometry")
                .isNull();
    }

    @Test
    void saysWhichTownsAnIncidentIsInByWhereItLiesAndByTheOneTheFeedNames() {
        Town zuia = new Town("zuia", "Zuia", List.of(), Province.ARABA);
        Town urkabustaiz = new Town("urkabustaiz", "Urkabustaiz", List.of(), Province.ARABA);
        // The accident is published in Zuia, at a point that lies just inside its neighbour.
        given(townAreas.crossedBy(argThat(geometry -> geometry != null && !geometry.isEmpty())))
                .willReturn(List.of(urkabustaiz));
        given(townAreas.named("Zuia")).willReturn(Optional.of(zuia));
        given(feed.fetch())
                .willReturn(snapshot(nextPublication(), accident("GUID_30"), roadworksWithoutPosition("GUID_31")));
        ingestion.ingest();

        assertThat(mvc.get().uri("/api/v1/incidents/GUID_30"))
                .bodyJson()
                .extractingPath("$.properties.towns")
                .isEqualTo(List.of("urkabustaiz", "zuia"));
        // Works with no position, in no town the feed names: on their road's page, and on no town's.
        assertThat(mvc.get().uri("/api/v1/incidents/GUID_31"))
                .bodyJson()
                .extractingPath("$.properties.towns")
                .isEqualTo(List.of());
    }

    @Test
    void listsTheIncidentsOfATownUnderAnyOfItsSlugs() {
        Town zuia = new Town("zuia", "Zuia", List.of(), Province.ARABA);
        given(townAreas.find("zuya")).willReturn(Optional.of(zuia));
        given(townAreas.named("Zuia")).willReturn(Optional.of(zuia));
        given(feed.fetch())
                .willReturn(snapshot(nextPublication(), accident("GUID_33"), roadworksWithoutPosition("GUID_34")));
        ingestion.ingest();

        // The accident is published in Zuia; the works, on the A-1, name no town and have no position.
        assertThat(mvc.get().uri("/api/v1/incidents/active?town=zuya"))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$.features[*].id")
                .isEqualTo(List.of("GUID_33"));
        assertThat(mvc.get().uri("/api/v1/incidents/active?town=zuya&road=a-1"))
                .bodyJson()
                .extractingPath("$.features.length()")
                .isEqualTo(0);
        assertThat(mvc.get().uri("/api/v1/incidents/active?town=atlantis"))
                .hasStatus(HttpStatus.NOT_FOUND)
                .bodyJson()
                .extractingPath("$.title")
                .isEqualTo("Town not found");
    }

    @Test
    void saysWhichProvincesAnIncidentIsInAndListsThoseOfAProvince() {
        Town zuia = new Town("zuia", "Zuia", List.of(), Province.ARABA);
        Town orozko = new Town("orozko", "Orozko", List.of(), Province.BIZKAIA);
        // The accident lies on the limit between two towns of two provinces; the works have no place,
        // and the feed says they are in Álava.
        given(townAreas.crossedBy(argThat(geometry -> geometry != null && !geometry.isEmpty())))
                .willReturn(List.of(orozko, zuia));
        given(townAreas.named("Zuia")).willReturn(Optional.of(zuia));
        given(feed.fetch())
                .willReturn(snapshot(nextPublication(), accident("GUID_40"), roadworksWithoutPosition("GUID_41")));
        ingestion.ingest();

        assertThat(mvc.get().uri("/api/v1/incidents/GUID_40"))
                .bodyJson()
                .extractingPath("$.properties.provinces")
                .isEqualTo(List.of("ARABA", "BIZKAIA"));
        assertThat(mvc.get().uri("/api/v1/incidents/GUID_41"))
                .bodyJson()
                .extractingPath("$.properties.provinces")
                .isEqualTo(List.of("ARABA"));
        assertThat(mvc.get().uri("/api/v1/incidents/active?province=bizkaia"))
                .bodyJson()
                .extractingPath("$.features[*].id")
                .isEqualTo(List.of("GUID_40"));
        // Under any of its names.
        assertThat(mvc.get().uri("/api/v1/incidents/active?province=alava"))
                .bodyJson()
                .extractingPath("$.features.length()")
                .isEqualTo(2);
        assertThat(mvc.get().uri("/api/v1/incidents/active?province=navarra"))
                .hasStatus(HttpStatus.NOT_FOUND)
                .bodyJson()
                .extractingPath("$.title")
                .isEqualTo("Province not found");
    }

    @Test
    void namesATownOnceWhenThePositionAndTheFeedAgree() {
        Town zuia = new Town("zuia", "Zuia", List.of(), Province.ARABA);
        given(townAreas.crossedBy(any())).willReturn(List.of(zuia));
        given(townAreas.named("Zuia")).willReturn(Optional.of(zuia));
        given(feed.fetch()).willReturn(snapshot(nextPublication(), accident("GUID_32")));
        ingestion.ingest();

        assertThat(mvc.get().uri("/api/v1/incidents/active"))
                .bodyJson()
                .extractingPath("$.features[0].properties.towns")
                .isEqualTo(List.of("zuia"));
    }

    @Test
    void callsThePlaceADirectionNamesWhatItsOwnPageCallsIt() {
        // The feed's destination, in capitals and in a spelling of its own: IRÚN for Irun.
        given(townAreas.named("DONOSTIA"))
                .willReturn(Optional.of(
                        new Town("donostia-san-sebastian", "Donostia/San Sebastián", List.of(), Province.GIPUZKOA)));
        given(feed.fetch()).willReturn(snapshot(nextPublication(), worksAlongTheGi20("GUID_41"), accident("GUID_42")));
        ingestion.ingest();

        assertThat(mvc.get().uri("/api/v1/incidents/GUID_41"))
                .bodyJson()
                .extractingPath("$.properties.direction")
                .isEqualTo("Donostia/San Sebastián");
        // A destination that is no municipality stays as the feed wrote it.
        assertThat(mvc.get().uri("/api/v1/incidents/GUID_42"))
                .bodyJson()
                .extractingPath("$.properties.direction")
                .isEqualTo("BILBAO");
    }

    @Test
    void callsTheTownTheFeedNamesWhatItsOwnPageCallsIt() {
        given(townAreas.named("Donostia-San Sebastián"))
                .willReturn(Optional.of(
                        new Town("donostia-san-sebastian", "Donostia/San Sebastián", List.of(), Province.GIPUZKOA)));
        given(feed.fetch()).willReturn(snapshot(nextPublication(), worksAlongTheGi20("GUID_37"), accident("GUID_38")));
        ingestion.ingest();

        assertThat(mvc.get().uri("/api/v1/incidents/GUID_37"))
                .bodyJson()
                .extractingPath("$.properties.municipality")
                .isEqualTo("Donostia/San Sebastián");
        // A name no municipality goes by stays as the feed wrote it.
        assertThat(mvc.get().uri("/api/v1/incidents/GUID_38"))
                .bodyJson()
                .extractingPath("$.properties.municipality")
                .isEqualTo("Zuia");
    }

    @Test
    void filtersByRoadInAnySpellingAndByViewport() {
        given(feed.fetch())
                .willReturn(snapshot(nextPublication(), accident("GUID_6"), roadworksWithoutPosition("GUID_7")));
        ingestion.ingest();

        assertThat(mvc.get().uri("/api/v1/incidents/active?road=a-1"))
                .bodyJson()
                .extractingPath("$.features[*].id")
                .isEqualTo(java.util.List.of("GUID_7"));
        // Around Zuia: the accident; the works have no position and cannot be in any viewport.
        assertThat(mvc.get().uri("/api/v1/incidents/active?bbox=-3.0,42.95,-2.8,43.05"))
                .bodyJson()
                .extractingPath("$.features[*].id")
                .isEqualTo(java.util.List.of("GUID_6"));
    }

    @Test
    void leavesOutWhatHasNotStartedUnlessAskedFor() {
        given(feed.fetch())
                .willReturn(snapshot(nextPublication(), accident("GUID_8"), Situations.eventNextWeek("GUID_9")));
        ingestion.ingest();

        assertThat(mvc.get().uri("/api/v1/incidents/active"))
                .bodyJson()
                .extractingPath("$.features[*].id")
                .isEqualTo(java.util.List.of("GUID_8"));
        assertThat(mvc.get().uri("/api/v1/incidents/active?includeUpcoming=true"))
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat()
                            .extractingPath("$.features[*].id")
                            .isEqualTo(java.util.List.of("GUID_9", "GUID_8"));
                    json.assertThat()
                            .extractingPath("$.features[0].properties.upcoming")
                            .isEqualTo(true);
                    json.assertThat()
                            .extractingPath("$.features[1].properties.upcoming")
                            .isEqualTo(false);
                });
    }

    @Test
    void saysWhenWhatWasAnnouncedAheadBegins(Scenario scenario) {
        // A race that closes the road, published before it starts and still published once it has.
        Instant announced = nextPublication();
        Instant begins = announced.plus(Duration.ofMinutes(5));
        given(feed.fetch())
                .willReturn(snapshot(announced, Situations.eventStarting("GUID_40", begins)))
                .willReturn(snapshot(nextPublication(), Situations.eventStarting("GUID_40", begins)));
        ingestion.ingest();

        scenario.stimulate(() -> ingestion.ingest())
                .andWaitForEventOfType(IncidentStarted.class)
                .matching(event -> event.incident().incidentId().equals("GUID_40"))
                .toArriveAndVerify(event -> {
                    assertThat(event.incident().validFrom()).isEqualTo(begins);
                    assertThat(event.incident().closesRoad()).isTrue();
                });
    }

    @Test
    void summarisesEachRoadForTheCatalogue() {
        given(feed.fetch())
                .willReturn(snapshot(
                        nextPublication(),
                        accident("GUID_10"),
                        roadworksWithoutPosition("GUID_11"),
                        Situations.eventNextWeek("GUID_12")));
        ingestion.ingest();

        assertThat(byRoad.summarize())
                .containsExactlyInAnyOrder(
                        new RoadIncidents(RoadCode.valueOf("AP-68"), 1, 0, 30.0, 30.0, 0),
                        new RoadIncidents(RoadCode.valueOf("A-1"), 1, 0, 350.0, 352.0, 0),
                        new RoadIncidents(RoadCode.valueOf("BI-3513"), 0, 1, 27.0, 27.0, 0));
    }

    @Test
    void countsWhatBeganOnEachRoadSinceTheFeedHasBeenWatched() {
        // In force when the feed was first read: it began before, on a day the history may not hold.
        given(feed.fetch()).willReturn(snapshot(nextPublication(), accident("GUID_20")));
        ingestion.ingest();
        assertThat(byRoad.summarize()).extracting(RoadIncidents::started).containsExactly(0);

        given(feed.fetch())
                .willReturn(snapshot(
                        nextPublication(), accident("GUID_20"), Situations.accident("GUID_21", 1, Instant.now())));
        ingestion.ingest();

        assertThat(byRoad.summarize()).extracting(RoadIncidents::started).containsExactly(1);
        assertThat(byRoad.watchingSince()).isPresent();
    }

    @Test
    void servesWhatHasBeenSeenOnARoadByType() {
        given(feed.fetch())
                .willReturn(snapshot(
                        nextPublication(),
                        accident("GUID_30"),
                        accident("GUID_31"),
                        roadworksWithoutPosition("GUID_32")));
        ingestion.ingest();

        assertThat(mvc.get().uri("/api/v1/incidents/seen?road=ap-68"))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat().extractingPath("$.incidents").isEqualTo(2);
                    json.assertThat().extractingPath("$.byType.ACCIDENT").isEqualTo(2);
                    json.assertThat().extractingPath("$.since").isNotNull();
                    // Both accidents began at km 30, on a Saturday night in the Basque Country.
                    json.assertThat()
                            .extractingPath("$.kilometres")
                            .isEqualTo(List.of(Map.of(
                                    "km",
                                    30,
                                    "accidents",
                                    2,
                                    "breakdowns",
                                    0,
                                    "obstructions",
                                    0,
                                    "roadworks",
                                    0,
                                    "other",
                                    0)));
                    json.assertThat()
                            .extractingPath("$.hours")
                            .isEqualTo(List.of(Map.of("weekday", 6, "hour", 23, "count", 2)));
                });
    }

    @Test
    void placesIncidentsWithoutCoordinatesAtTheirKilometres() {
        GeometryFactory wgs84 = new GeometryFactory(new PrecisionModel(), 4326);
        given(kilometres.trace(RoadCode.valueOf("A-1"), 350.0, 352.0))
                .willReturn(Optional.of(wgs84.createLineString(new Coordinate[] {
                    new Coordinate(-2.70, 42.85), new Coordinate(-2.69, 42.86), new Coordinate(-2.68, 42.87)
                })));
        given(feed.fetch())
                .willReturn(snapshot(nextPublication(), accident("GUID_13"), roadworksWithoutPosition("GUID_14")));
        ingestion.ingest();

        assertThat(mvc.get().uri("/api/v1/incidents/GUID_14")).bodyJson().satisfies(json -> {
            json.assertThat().extractingPath("$.geometry.type").isEqualTo("LineString");
            json.assertThat().extractingPath("$.properties.position").isEqualTo("ESTIMATED");
        });
        assertThat(mvc.get().uri("/api/v1/incidents/GUID_13"))
                .bodyJson()
                .extractingPath("$.properties.position")
                .isEqualTo("PUBLISHED");
    }

    @Test
    void laysAStretchAlongTheRoadsCourse() {
        GeometryFactory wgs84 = new GeometryFactory(new PrecisionModel(), 4326);
        RoadCode gi20 = RoadCode.valueOf("GI-20");
        given(courses.between(eq(gi20), any(), any())).willReturn(Optional.of(wgs84.createLineString(new Coordinate[] {
            new Coordinate(-1.98, 43.29), new Coordinate(-1.975, 43.297), new Coordinate(-1.96, 43.30)
        })));
        given(feed.fetch()).willReturn(snapshot(nextPublication(), worksAlongTheGi20("GUID_18")));
        ingestion.ingest();

        assertThat(mvc.get().uri("/api/v1/incidents/GUID_18")).bodyJson().satisfies(json -> {
            json.assertThat().extractingPath("$.geometry.coordinates.length()").isEqualTo(3);
            json.assertThat().extractingPath("$.properties.position").isEqualTo("TRACED");
        });
    }

    @Test
    void followsTheRoadsCourseBetweenKilometrePointsAndCrossesItsGapsStraight() {
        GeometryFactory wgs84 = new GeometryFactory(new PrecisionModel(), 4326);
        RoadCode a1 = RoadCode.valueOf("A-1");
        given(courses.course(a1)).willReturn(Optional.of(wgs84.createMultiLineString(new LineString[] {
            wgs84.createLineString(new Coordinate[] {new Coordinate(-2.70, 42.85), new Coordinate(-2.69, 42.86)})
        })));
        given(courses.onto(eq(a1), any())).willAnswer(call -> Optional.of(call.getArgument(1)));
        given(kilometres.locate(a1, 350.0)).willReturn(Optional.of(wgs84.createPoint(new Coordinate(-2.70, 42.85))));
        given(kilometres.locate(a1, 352.0)).willReturn(Optional.of(wgs84.createPoint(new Coordinate(-2.68, 42.87))));
        given(kilometres.trace(a1, 350.0, 352.0)).willReturn(Optional.of(wgs84.createLineString(new Coordinate[] {
            new Coordinate(-2.70, 42.85), new Coordinate(-2.69, 42.86), new Coordinate(-2.68, 42.87)
        })));
        // From km 350 to km 351 the course is known; from km 351 on, OpenStreetMap leaves a gap.
        given(courses.between(eq(a1), argThat(point -> point.getX() == -2.70), argThat(point -> point.getX() == -2.69)))
                .willReturn(Optional.of(wgs84.createLineString(new Coordinate[] {
                    new Coordinate(-2.70, 42.85), new Coordinate(-2.695, 42.857), new Coordinate(-2.69, 42.86)
                })));
        given(feed.fetch()).willReturn(snapshot(nextPublication(), roadworksWithoutPosition("GUID_20")));
        ingestion.ingest();

        assertThat(mvc.get().uri("/api/v1/incidents/GUID_20")).bodyJson().satisfies(json -> {
            json.assertThat()
                    .extractingPath("$.geometry.coordinates")
                    .isEqualTo(List.of(
                            List.of(-2.70, 42.85),
                            List.of(-2.695, 42.857),
                            List.of(-2.69, 42.86),
                            List.of(-2.68, 42.87)));
            json.assertThat().extractingPath("$.properties.position").isEqualTo("ESTIMATED");
        });
    }

    @Test
    void leavesOffTheMapWhatItsKilometreWouldPlaceAwayFromTheRoad() {
        GeometryFactory wgs84 = new GeometryFactory(new PrecisionModel(), 4326);
        RoadCode a1 = RoadCode.valueOf("A-1");
        // The road's course is known, and the kilometres are nowhere near it.
        given(courses.course(a1)).willReturn(Optional.of(wgs84.createMultiLineString(new LineString[] {
            wgs84.createLineString(new Coordinate[] {new Coordinate(-2.60, 42.80), new Coordinate(-2.50, 42.90)})
        })));
        given(kilometres.locate(eq(a1), org.mockito.ArgumentMatchers.anyDouble()))
                .willReturn(Optional.of(wgs84.createPoint(new Coordinate(-2.70, 42.85))));
        given(kilometres.trace(a1, 350.0, 352.0)).willReturn(Optional.of(wgs84.createLineString(new Coordinate[] {
            new Coordinate(-2.70, 42.85), new Coordinate(-2.68, 42.87)
        })));
        given(feed.fetch()).willReturn(snapshot(nextPublication(), roadworksWithoutPosition("GUID_19")));
        ingestion.ingest();

        assertThat(mvc.get().uri("/api/v1/incidents/GUID_19")).bodyJson().satisfies(json -> {
            json.assertThat().extractingPath("$.geometry").isNull();
            json.assertThat().extractingPath("$.properties.position").isNull();
        });
    }

    @Test
    void tellsTheTownOfWhatIsLeftOffTheMapByItsKilometrePoint() {
        GeometryFactory wgs84 = new GeometryFactory(new PrecisionModel(), 4326);
        RoadCode a1 = RoadCode.valueOf("A-1");
        Town gasteiz = new Town("vitoria-gasteiz", "Vitoria-Gasteiz", List.of(), Province.ARABA);
        // What is mapped of the road ends before these kilometres, whose points are known.
        given(courses.course(a1)).willReturn(Optional.of(wgs84.createMultiLineString(new LineString[] {
            wgs84.createLineString(new Coordinate[] {new Coordinate(-2.60, 42.80), new Coordinate(-2.50, 42.90)})
        })));
        Point km350 = wgs84.createPoint(new Coordinate(-2.70, 42.85));
        given(kilometres.locate(a1, 350.0)).willReturn(Optional.of(km350));
        given(townAreas.crossedBy(km350)).willReturn(List.of(gasteiz));
        given(feed.fetch()).willReturn(snapshot(nextPublication(), roadworksWithoutPosition("GUID_33")));
        ingestion.ingest();

        assertThat(mvc.get().uri("/api/v1/incidents/GUID_33")).bodyJson().satisfies(json -> {
            json.assertThat().extractingPath("$.geometry").isNull();
            json.assertThat().extractingPath("$.properties.towns").isEqualTo(List.of("vitoria-gasteiz"));
        });
    }

    @Test
    void placesWorksOnAJunctionsSlipRoadsAtTheJunction() {
        GeometryFactory wgs84 = new GeometryFactory(new PrecisionModel(), 4326);
        given(kilometres.locate(RoadCode.valueOf("GI-20"), 10.0))
                .willReturn(Optional.of(wgs84.createPoint(new Coordinate(-1.98, 43.29))));
        given(feed.fetch()).willReturn(snapshot(nextPublication(), worksOnAJunction("GUID_34")));
        ingestion.ingest();

        assertThat(mvc.get().uri("/api/v1/incidents/active?road=gi-20"))
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat().extractingPath("$.features[0].id").isEqualTo("GUID_34");
                    json.assertThat()
                            .extractingPath("$.features[0].properties.kmFrom")
                            .isEqualTo(10.0);
                    json.assertThat()
                            .extractingPath("$.features[0].properties.kmTo")
                            .isNull();
                    json.assertThat()
                            .extractingPath("$.features[0].properties.junction")
                            .isEqualTo(true);
                    json.assertThat()
                            .extractingPath("$.features[0].properties.position")
                            .isEqualTo("ESTIMATED");
                    json.assertThat()
                            .extractingPath("$.features[0].geometry.coordinates")
                            .isEqualTo(List.of(-1.98, 43.29));
                });
        // What is on the road itself says so.
        given(feed.fetch()).willReturn(snapshot(nextPublication(), accident("GUID_35")));
        ingestion.ingest();
        assertThat(mvc.get().uri("/api/v1/incidents/GUID_35"))
                .bodyJson()
                .extractingPath("$.properties.junction")
                .isEqualTo(false);
    }

    @Test
    void readsAgainWhatItStoredBeforeItReadTheFeedBetter(Scenario scenario) {
        // Stored by a Bidean that took a junction's name for no road at all.
        given(feed.fetch()).willReturn(snapshot(nextPublication(), worksOnAJunctionReadAsNoRoad("GUID_36")));
        ingestion.ingest();
        assertThat(mvc.get().uri("/api/v1/incidents/GUID_36"))
                .bodyJson()
                .extractingPath("$.properties.road")
                .isNull();

        // The publisher has not edited it: the same version, which this Bidean reads as the GI-20's.
        Instant second = nextPublication();
        given(feed.fetch()).willReturn(snapshot(second, worksOnAJunction("GUID_36")));
        scenario.stimulate(() -> ingestion.ingest())
                .andWaitForEventOfType(PublicationApplied.class)
                .matching(applied -> applied.publishedAt().equals(second))
                .toArriveAndVerify(applied -> assertThat(applied.updated()).isZero());

        assertThat(mvc.get().uri("/api/v1/incidents/GUID_36")).bodyJson().satisfies(json -> {
            json.assertThat().extractingPath("$.properties.road").isEqualTo("GI-20");
            json.assertThat().extractingPath("$.properties.kmFrom").isEqualTo(10.0);
            json.assertThat().extractingPath("$.properties.kmTo").isNull();
            json.assertThat().extractingPath("$.properties.junction").isEqualTo(true);
        });
    }

    @Test
    void tellsTheKilometreIndexWhereTheFeedPlacesItsKilometres() {
        Instant published = nextPublication();
        given(feed.fetch())
                .willReturn(snapshot(
                        published,
                        accident("GUID_15"),
                        worksAlongTheGi20("GUID_16"),
                        roadworksWithoutPosition("GUID_17")));
        ingestion.ingest();

        RoadCode gi20 = RoadCode.valueOf("GI-20");
        // A point at its kilometre; a stretch at both ends; works without coordinates place nothing.
        verify(anchors)
                .record(
                        eq("GUID_15"),
                        eq(RoadCode.valueOf("AP-68")),
                        eq(30.0),
                        argThat(point -> point.getX() == -2.8997 && point.getY() == 43.0085),
                        eq(published));
        verify(anchors)
                .record(
                        eq("GUID_16"),
                        eq(gi20),
                        eq(10.0),
                        argThat(point -> point.getX() == -1.98 && point.getY() == 43.29),
                        eq(published));
        verify(anchors)
                .record(
                        eq("GUID_16"),
                        eq(gi20),
                        eq(12.0),
                        argThat(point -> point.getX() == -1.96 && point.getY() == 43.30),
                        eq(published));
        verifyNoMoreInteractions(anchors);
    }

    @Test
    void tellsWhichWayAlongTheRoadEachIncidentConcerns(Scenario scenario) {
        RoadCode ap68 = RoadCode.valueOf("AP-68");
        given(kilometres.points())
                .willReturn(List.of(
                        new KilometreLocation(ap68, 0, -2.930, 43.250),
                        new KilometreLocation(ap68, 10, -2.920, 43.160),
                        new KilometreLocation(ap68, 20, -2.910, 43.080),
                        new KilometreLocation(ap68, 30, -2.900, 43.009),
                        new KilometreLocation(ap68, 40, -2.880, 42.930)));
        given(towns.locations()).willReturn(List.of(new TownLocation("Bilbao", -2.935, 43.257)));
        given(feed.fetch())
                .willReturn(snapshot(nextPublication(), accident("GUID_16"), roadworksWithoutPosition("GUID_17")));

        // The accident at km 30 is towards Bilbao, which the AP-68 leaves from at km 0.
        scenario.stimulate(() -> ingestion.ingest())
                .andWaitForEventOfType(IncidentOpened.class)
                .matching(event -> event.incidentId().equals("GUID_16"))
                .toArriveAndVerify(event -> assertThat(event.travelDirection()).isEqualTo(TravelDirection.DECREASING));
        assertThat(mvc.get().uri("/api/v1/incidents/GUID_16"))
                .bodyJson()
                .extractingPath("$.properties.travelDirection")
                .isEqualTo("DECREASING");
        // Nothing is known of the A-1 here, so the works towards Madrid may concern either way.
        assertThat(mvc.get().uri("/api/v1/incidents/GUID_17"))
                .bodyJson()
                .extractingPath("$.properties.travelDirection")
                .isEqualTo("UNKNOWN");
    }

    @Test
    void measuresHowLongClearedIncidentsLasted() {
        Instant first = nextPublication();
        Instant firstMissing = nextPublication();
        given(feed.fetch())
                .willReturn(snapshot(first, accident("GUID_15")))
                .willReturn(snapshot(firstMissing))
                .willReturn(snapshot(nextPublication()));
        ingestion.ingest();
        ingestion.ingest();
        ingestion.ingest();

        long minutes = Duration.between(Situations.STARTED, firstMissing).toMinutes();
        assertThat(mvc.get().uri("/api/v1/incidents/durations?road=ap68"))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat().extractingPath("$[0].type").isEqualTo("ACCIDENT");
                    json.assertThat().extractingPath("$[0].incidents").isEqualTo(1);
                    json.assertThat().extractingPath("$[0].medianMinutes").isEqualTo((int) minutes);
                    // Not the long tail: that is mostly incidents the publisher withdrew late.
                    json.assertThat().doesNotHavePath("$[0].p75Minutes");
                });

        // Every card on every page asks for these: the answer is kept, not worked out each time.
        incidents.deleteAll();
        assertThat(mvc.get().uri("/api/v1/incidents/durations?road=ap68"))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$[0].incidents")
                .isEqualTo(1);
        assertThat(mvc.get().uri("/api/v1/incidents/durations"))
                .hasStatusOk()
                .bodyJson()
                .isLenientlyEqualTo("[]");
    }

    @Test
    void leavesOutOfTheDurationsWhatClearedWhileTheFeedWasSilent() {
        Instant beforeSilence = nextPublication();
        // Seven hours without a new publication, as from 13:48 on 21 Dec 2026.
        publications.addAndGet(42);
        Instant afterSilence = nextPublication();
        given(feed.fetch())
                .willReturn(snapshot(beforeSilence, accident("GUID_16")))
                .willReturn(snapshot(afterSilence))
                .willReturn(snapshot(nextPublication()));
        ingestion.ingest();
        ingestion.ingest();
        ingestion.ingest();

        // Cleared, at the first publication after the silence: it ended at some time in it.
        assertThat(incidents.findById("GUID_16"))
                .get()
                .extracting(Incident::status, Incident::clearedAt)
                .containsExactly(IncidentStatus.CLEARED, afterSilence);
        assertThat(mvc.get().uri("/api/v1/incidents/durations?road=ap68"))
                .hasStatusOk()
                .bodyJson()
                .isLenientlyEqualTo("[]");
    }

    @Test
    void answersErrorsWithProblemDetails() {
        assertThat(mvc.get().uri("/api/v1/incidents/GUID_none"))
                .hasStatus(HttpStatus.NOT_FOUND)
                .hasContentType("application/problem+json")
                .bodyJson()
                .extractingPath("$.title")
                .isEqualTo("Incident not found");
        assertThat(mvc.get().uri("/api/v1/incidents/active?bbox=1,2,3")).hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(mvc.get().uri("/api/v1/incidents/active?road=nowhere")).hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(mvc.get().uri("/api/v2/incidents/active")).hasStatus(HttpStatus.BAD_REQUEST);
    }

    private static Instant nextPublication() {
        return Instant.parse("2026-12-13T00:00:00Z").plus(Duration.ofMinutes(10 * publications.incrementAndGet()));
    }
}
