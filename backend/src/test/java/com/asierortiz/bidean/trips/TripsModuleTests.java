package com.asierortiz.bidean.trips;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyBoolean;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import com.asierortiz.bidean.TestcontainersConfiguration;
import com.asierortiz.bidean.courses.RoadCourses;
import com.asierortiz.bidean.feeds.FeedPlace;
import com.asierortiz.bidean.feeds.FeedPlace.Kind;
import com.asierortiz.bidean.feeds.FeedRoute;
import com.asierortiz.bidean.feeds.FeedUnavailableException;
import com.asierortiz.bidean.feeds.RouteFeed;
import com.asierortiz.bidean.history.KilometreIndex;
import com.asierortiz.bidean.history.NearestKilometre;
import com.asierortiz.bidean.roads.KnownRoads;
import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.towns.Province;
import com.asierortiz.bidean.towns.Town;
import com.asierortiz.bidean.towns.TownAreas;
import io.micrometer.core.instrument.MeterRegistry;
import java.time.LocalDate;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.PrecisionModel;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/**
 * The drive between two places as the API tells it, with the routing engine, the places, the
 * municipalities, the kilometre points and the roads played by the other modules' public interfaces.
 */
@ApplicationModuleTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@TestPropertySource(properties = "bidean.trips.per-address=5")
class TripsModuleTests {

    static final GeometryFactory WGS84 = new GeometryFactory(new PrecisionModel(), 4326);

    static final Point VITORIA = point(-2.6727, 42.8467);
    static final Point AMURRIO = point(-3.0003, 43.0522);
    static final Point IBARRA_OF_OROZKO = point(-2.76, 43.10);
    static final Point IBARRA_OF_ARAMAIO = point(-2.57, 43.05);

    static final RoadCode N622 = RoadCode.valueOf("N-622");
    static final RoadCode AP68 = RoadCode.valueOf("AP-68");

    @MockitoBean
    RouteFeed engine;

    @MockitoBean
    RoadCourses courses;

    @MockitoBean
    TownAreas towns;

    @MockitoBean
    KilometreIndex kilometres;

    @MockitoBean
    KnownRoads roads;

    @Autowired
    MockMvcTester mvc;

    @Autowired
    MeterRegistry metrics;

    @Autowired
    Trips trips;

    @Autowired
    TripLimits limits;

    /** What the counters said before the test: they are the application's, and outlive it. */
    final Map<String, Double> before = new HashMap<>();

    @BeforeEach
    void somePlacesAndRoads() {
        // No drive kept and no address counted from the test before.
        trips.forget();
        limits.forget();
        for (String outcome : List.of("served", "cached", "refused", "unavailable")) {
            before.put(
                    outcome, metrics.counter("bidean.trips", "outcome", outcome).count());
        }
        before.put("turned away", turnedAway());
        given(courses.places())
                .willReturn(List.of(
                        new FeedPlace("Vitoria-Gasteiz", Kind.CITY, VITORIA),
                        new FeedPlace("Amurrio", Kind.TOWN, AMURRIO),
                        new FeedPlace("Ibarra", Kind.HAMLET, IBARRA_OF_OROZKO),
                        new FeedPlace("Ibarra", Kind.HAMLET, IBARRA_OF_ARAMAIO)));
        given(towns.all()).willReturn(List.of());
        given(towns.crossedBy(any())).willAnswer(asked -> {
            Geometry where = asked.getArgument(0);
            if (where.equals(AMURRIO)) {
                return List.of(new Town("amurrio", "Amurrio", List.of(), Province.ARABA));
            }
            if (where.equals(IBARRA_OF_OROZKO)) {
                return List.of(new Town("orozko", "Orozko", List.of(), Province.BIZKAIA));
            }
            if (where.equals(IBARRA_OF_ARAMAIO)) {
                return List.of(new Town("aramaio", "Aramaio", List.of(), Province.ARABA));
            }
            return List.of();
        });
        given(roads.codes()).willReturn(Set.of(N622, AP68));
        // The N-622 counts its kilometres northwards from latitude 42.80, one to a hundredth of a
        // degree, as far as its kilometre 25.5: beyond it a place is that much farther from the road.
        given(kilometres.kilometreAt(eq(N622), any())).willAnswer(asked -> {
            double latitude = asked.<Point>getArgument(1).getY();
            double known = Math.min(latitude, 43.055);
            return Optional.of(new NearestKilometre((known - 42.80) * 100, (latitude - known) * 100_000));
        });
        given(kilometres.kilometreAt(eq(AP68), any())).willReturn(Optional.empty());
        given(engine.routes(any(), any(), anyBoolean())).willReturn(List.of(drive()));
    }

    @Test
    void findsThePlacesANameMayMeanEachWithItsMunicipality() {
        assertThat(mvc.get().uri("/api/v1/places?q=ibar"))
                .hasStatusOk()
                .hasHeader("Cache-Control", "max-age=3600, public")
                .bodyJson()
                .isLenientlyEqualTo("""
                        [
                          {"slug": "ibarra-orozko", "name": "Ibarra", "kind": "HAMLET",
                           "town": {"slug": "orozko", "name": "Orozko"}, "province": "BIZKAIA",
                           "longitude": -2.76, "latitude": 43.1},
                          {"slug": "ibarra-aramaio", "name": "Ibarra", "kind": "HAMLET",
                           "town": {"slug": "aramaio", "name": "Aramaio"}, "province": "ARABA"}
                        ]
                        """);
        assertThat(mvc.get().uri("/api/v1/places?q=a")).hasStatusOk().bodyJson().isEqualTo("[]");
        assertThat(mvc.get().uri("/api/v1/places")).hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void namesOnePlaceByItsSlug() {
        assertThat(mvc.get().uri("/api/v1/places/amurrio"))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$.town.name")
                .isEqualTo("Amurrio");
        assertThat(mvc.get().uri("/api/v1/places/nowhere"))
                .hasStatus(HttpStatus.NOT_FOUND)
                .hasContentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
                .bodyJson()
                .extractingPath("$.title")
                .isEqualTo("Place not found");
    }

    @Test
    void tellsADriveByTheRoadsBideanKnows() {
        assertThat(mvc.get().uri("/api/v1/trips?from=vitoria-gasteiz&to=amurrio"))
                .hasStatusOk()
                .hasHeader("Cache-Control", "max-age=3600, public")
                .bodyJson()
                .isLenientlyEqualTo("""
                        {
                          "from": {"slug": "vitoria-gasteiz", "name": "Vitoria-Gasteiz", "kind": "CITY", "town": null},
                          "to": {"slug": "amurrio", "name": "Amurrio", "town": {"slug": "amurrio", "name": "Amurrio"}},
                          "mapDate": "2026-12-26",
                          "routes": [
                            {
                              "km": 26.5,
                              "minutes": 27,
                              "tolls": true,
                              "stretches": [
                                {"road": "N-622", "from": 5.5, "to": 25.5, "direction": "INCREASING", "km": 20.0},
                                {"road": "AP-68", "from": null, "to": null, "direction": null, "km": 6.0}
                              ],
                              "otherKm": 0.5,
                              "otherRoads": [],
                              "otherLine": {"type": "MultiLineString"}
                            }
                          ]
                        }
                        """);
        // The engine is asked about the two places as OpenStreetMap places them, and nothing else.
        verify(engine).routes(VITORIA, AMURRIO, false);
        assertThat(counted("served")).isEqualTo(1);
    }

    @Test
    void asksTheEngineToKeepOffTheTollRoads() {
        assertThat(mvc.get().uri("/api/v1/trips?from=vitoria-gasteiz&to=amurrio&avoidTolls=true"))
                .hasStatusOk();

        verify(engine).routes(VITORIA, AMURRIO, true);
    }

    @Test
    void tellsAnotherWayOnlyWhenItGoesAlongOtherRoads() {
        FeedRoute same = drive();
        FeedRoute other =
                new FeedRoute(30_000, 2_000, List.of(step(30_000, 42.85, false, AP68)), LocalDate.of(2026, 12, 26));
        given(engine.routes(any(), any(), anyBoolean())).willReturn(List.of(drive(), same, other));

        assertThat(mvc.get().uri("/api/v1/trips?from=vitoria-gasteiz&to=amurrio"))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$.routes[*].km")
                .isEqualTo(List.of(26.5, 30.0));
    }

    @Test
    void hasNoWayWhereNoRoadJoinsTheTwoPlaces() {
        given(engine.routes(any(), any(), anyBoolean())).willReturn(List.of());

        assertThat(mvc.get().uri("/api/v1/trips?from=vitoria-gasteiz&to=amurrio"))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$.routes")
                .isEqualTo(List.of());
    }

    @Test
    void keepsADriveSoThatTheSameTwoPlacesDoNotReachTheEngineAgain() {
        for (int i = 0; i < 3; i++) {
            assertThat(mvc.get().uri("/api/v1/trips?from=vitoria-gasteiz&to=amurrio"))
                    .hasStatusOk();
        }
        // The way back is another drive, and so is the same one off the toll roads.
        assertThat(mvc.get().uri("/api/v1/trips?from=amurrio&to=vitoria-gasteiz"))
                .hasStatusOk();
        assertThat(mvc.get().uri("/api/v1/trips?from=vitoria-gasteiz&to=amurrio&avoidTolls=true"))
                .hasStatusOk();

        verify(engine, times(1)).routes(VITORIA, AMURRIO, false);
        verify(engine, times(1)).routes(AMURRIO, VITORIA, false);
        verify(engine, times(1)).routes(VITORIA, AMURRIO, true);
        assertThat(counted("served")).isEqualTo(3);
        assertThat(counted("cached")).isEqualTo(2);
    }

    @Test
    void refusesPlacesItDoesNotKnowAndADriveFromAPlaceToItself() {
        assertThat(mvc.get().uri("/api/v1/trips?from=nowhere&to=amurrio"))
                .hasStatus(HttpStatus.NOT_FOUND)
                .bodyJson()
                .extractingPath("$.detail")
                .isEqualTo("No place goes by nowhere");
        assertThat(mvc.get().uri("/api/v1/trips?from=amurrio&to=amurrio"))
                .hasStatus(HttpStatus.BAD_REQUEST)
                .bodyJson()
                .extractingPath("$.title")
                .isEqualTo("Not a drive");
        // Coordinates are no place: the engine is never asked about a point somebody chose.
        assertThat(mvc.get().uri("/api/v1/trips?from=-2.67,42.84&to=amurrio")).hasStatus(HttpStatus.NOT_FOUND);
        assertThat(mvc.get().uri("/api/v1/trips?from=amurrio")).hasStatus(HttpStatus.BAD_REQUEST);

        verify(engine, never()).routes(any(), any(), anyBoolean());
    }

    @Test
    void saysSoWhileTheEngineCannotBeAskedAndKeepsNothingOfIt() {
        given(engine.routes(any(), any(), anyBoolean()))
                .willThrow(new FeedUnavailableException("The routing engine is unavailable", null))
                .willReturn(List.of(drive()));

        assertThat(mvc.get().uri("/api/v1/trips?from=vitoria-gasteiz&to=amurrio"))
                .hasStatus(HttpStatus.SERVICE_UNAVAILABLE)
                .hasHeader("Retry-After", "10")
                .hasContentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
                .bodyJson()
                .extractingPath("$.title")
                .isEqualTo("Routes unavailable");
        assertThat(counted("unavailable")).isEqualTo(1);
        // Asked again once it is back, the drive is worked out: a failure is not kept for a day.
        assertThat(mvc.get().uri("/api/v1/trips?from=vitoria-gasteiz&to=amurrio"))
                .hasStatusOk();
    }

    @Test
    void turnsAnAddressAwayOnceItHasAskedForTooManyDrives() {
        for (int i = 0; i < 5; i++) {
            assertThat(tripFrom("203.0.113.7")).hasStatusOk();
        }

        assertThat(tripFrom("203.0.113.7"))
                .hasStatus(HttpStatus.TOO_MANY_REQUESTS)
                .hasHeader("Retry-After", "600")
                .hasContentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
                .bodyJson()
                .extractingPath("$.title")
                .isEqualTo("Too many requests");
        assertThat(counted("refused")).isEqualTo(1);
        // And among what every limit on an address turns away, for the one panel that shows them all.
        assertThat(turnedAway() - before.get("turned away")).isEqualTo(1);
        // Everybody else is served as before, and so is the server's own network, however much it asks.
        assertThat(tripFrom("203.0.113.8")).hasStatusOk();
        for (int i = 0; i < 8; i++) {
            assertThat(tripFrom("172.18.0.5")).hasStatusOk();
        }
        // Five drives asked for by one address, all the same: the engine worked out one.
        verify(engine, times(1)).routes(argThat(VITORIA::equals), any(), anyBoolean());
    }

    private MvcTestResult tripFrom(String address) {
        return mvc.get()
                .uri("/api/v1/trips?from=vitoria-gasteiz&to=amurrio")
                .with(request -> {
                    request.setRemoteAddr(address);
                    return request;
                })
                .exchange();
    }

    /** The drives refused so far, as the meter of every limit counts them. */
    private double turnedAway() {
        return metrics.counter("bidean.requests.refused", "limit", "trips").count();
    }

    /** How many drives went that way in this test. */
    private double counted(String outcome) {
        return metrics.counter("bidean.trips", "outcome", outcome).count() - before.get(outcome);
    }

    /**
     * Half a kilometre of streets, twenty of the N-622 northwards from its kilometre 5.5, and six of
     * the AP-68, a toll road: 26.5 km in 1,600 seconds.
     */
    private static FeedRoute drive() {
        return new FeedRoute(
                26_500,
                1_600,
                List.of(step(500, 42.85, false), step(20_000, 42.855, false, N622), step(6_000, 43.055, true, AP68)),
                LocalDate.of(2026, 12, 26));
    }

    /** Due north from a latitude, a hundred metres to each thousandth of a degree. */
    private static FeedRoute.Step step(double metres, double latitude, boolean toll, RoadCode... roads) {
        Point from = point(-2.7, latitude);
        Point to = point(-2.7, latitude + metres / 100_000);
        return new FeedRoute.Step(List.of(roads), metres, from, to, toll, WGS84.createLineString(new Coordinate[] {
            from.getCoordinate(), to.getCoordinate()
        }));
    }

    private static Point point(double longitude, double latitude) {
        return WGS84.createPoint(new Coordinate(longitude, latitude));
    }
}
