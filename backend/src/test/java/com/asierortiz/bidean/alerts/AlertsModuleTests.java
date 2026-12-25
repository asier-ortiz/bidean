package com.asierortiz.bidean.alerts;

import static com.github.tomakehurst.wiremock.client.WireMock.aResponse;
import static com.github.tomakehurst.wiremock.client.WireMock.post;
import static com.github.tomakehurst.wiremock.client.WireMock.postRequestedFor;
import static com.github.tomakehurst.wiremock.client.WireMock.urlPathEqualTo;
import static com.github.tomakehurst.wiremock.core.WireMockConfiguration.wireMockConfig;
import static org.assertj.core.api.Assertions.assertThat;

import com.asierortiz.bidean.TestcontainersConfiguration;
import com.asierortiz.bidean.incidents.IncidentCleared;
import com.asierortiz.bidean.incidents.IncidentOpened;
import com.asierortiz.bidean.incidents.IncidentStarted;
import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.shared.TravelDirection;
import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.verification.LoggedRequest;
import java.nio.charset.StandardCharsets;
import java.security.KeyPair;
import java.security.interfaces.ECPublicKey;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalTime;
import java.time.ZoneId;
import java.util.Collections;
import java.util.List;
import java.util.function.BooleanSupplier;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

/**
 * Alerts end to end: subscribing over the API, incident events from the incidents module, and the
 * encrypted, signed request a push service (WireMock) receives, decrypted with the browser's key.
 */
@ApplicationModuleTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class AlertsModuleTests {

    static final WireMockServer pushService =
            new WireMockServer(wireMockConfig().dynamicPort());

    static {
        pushService.start();
    }

    @AfterAll
    static void stopPushService() {
        pushService.stop();
    }

    @DynamicPropertySource
    static void acceptTheTestPushService(DynamicPropertyRegistry registry) {
        registry.add("bidean.push.allowed-hosts", () -> "localhost");
        registry.add("bidean.push.allow-http", () -> "true");
    }

    @Autowired
    MockMvcTester mvc;

    @Autowired
    ApplicationEventPublisher events;

    @Autowired
    PlatformTransactionManager transactions;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    JsonMapper json;

    static int subscriptionsMade;

    KeyPair browser;
    byte[] browserPublic;
    final byte[] auth = new byte[16];

    @BeforeEach
    void freshBrowser() throws Exception {
        // A listener of the test before may still be at it, and would send to this test's push service.
        for (int i = 0; i < 100 && beingHandled("%") > 0; i++) {
            Thread.sleep(50);
        }
        pushService.resetAll();
        pushService.stubFor(
                post(urlPathEqualTo("/push/browser")).willReturn(aResponse().withStatus(201)));
        jdbc.sql("DELETE FROM push_subscription").update();
        browser = WebPushCrypto.generateKeyPair();
        browserPublic = WebPushCrypto.encode((ECPublicKey) browser.getPublic());
        new java.security.SecureRandom().nextBytes(auth);
    }

    @Test
    void notifiesOnceAboutAnAccidentOnATripAndAgainWhenItClears() throws Exception {
        subscribe(allDay());

        publish(accident("GUID_1"));
        await(() -> requests().size() == 1);
        publish(accident("GUID_1"));
        publish(new IncidentCleared(
                "GUID_1", IncidentType.ACCIDENT, RoadCode.valueOf("AP-68"), Instant.now(), Duration.ofMinutes(40)));
        await(() -> requests().size() == 2);

        String opened = decrypt(requests().get(0));
        assertThat(opened)
                .contains("\"title\":\"Accidente en la AP-68\"")
                .contains("\"body\":\"km 30 · Casa → trabajo\"")
                .contains("\"url\":\"/es/carretera/ap-68\"");
        assertThat(decrypt(requests().get(1))).contains("Despejado en la AP-68: accidente");
        LoggedRequest request = requests().get(0);
        assertThat(request.getHeader("Content-Encoding")).isEqualTo("aes128gcm");
        assertThat(request.getHeader("TTL")).isEqualTo("3600");
        assertThat(request.getHeader("Authorization")).startsWith("vapid t=").contains(", k=");
    }

    @Test
    void staysQuietOutsideTheTripsHoursAndAboutRoadworks() throws Exception {
        LocalTime now = LocalTime.now(ZoneId.of("Europe/Madrid"));
        subscribe(new Alert(
                "Casa → trabajo",
                List.of(new Alert.Leg("AP-68", 0.0, 40.0, null)),
                List.of(1, 2, 3, 4, 5, 6, 7),
                now.plusHours(2),
                now.plusHours(3),
                true));

        publish(accident("GUID_2"));
        // Listeners run asynchronously: this one has to be done (not) sending before the alerts change.
        awaitHandled("GUID_2");
        assertThat(requests()).isEmpty();

        subscribe(allDay());
        publish(roadworks("GUID_3", "freeFlow", Instant.now()));
        awaitHandled("GUID_3");
        assertThat(requests()).isEmpty();
    }

    @Test
    void tellsOfRoadworksThatCloseTheRoadAndOfTheirEnd() throws Exception {
        subscribe(allDay());

        publish(roadworks("GUID_10", "impossible", Instant.now()));
        await(() -> requests().size() == 1);
        publish(new IncidentCleared(
                "GUID_10", IncidentType.ROADWORKS, RoadCode.valueOf("AP-68"), Instant.now(), Duration.ofHours(6)));
        await(() -> requests().size() == 2);

        assertThat(decrypt(requests().get(0)))
                .contains("\"title\":\"Cortada la AP-68: obras\"")
                .contains("\"body\":\"km 30 · Casa → trabajo\"");
        assertThat(decrypt(requests().get(1))).contains("Despejado en la AP-68: obras");
    }

    @Test
    void saysNothingOfAClosedSlipRoadWhichLeavesTheRoadOpen() throws Exception {
        subscribe(allDay());

        IncidentOpened slipRoad = new IncidentOpened(
                "GUID_12",
                IncidentType.ROADWORKS,
                RoadCode.valueOf("AP-68"),
                30.0,
                null,
                null,
                TravelDirection.UNKNOWN,
                Instant.now(),
                "impossible",
                true,
                null,
                null);
        assertThat(slipRoad.closesRoad()).isFalse();
        publish(slipRoad);
        awaitHandled("GUID_12");

        assertThat(requests()).isEmpty();
    }

    @Test
    void readsAnOpenedIncidentStoredBeforeJunctionsWereTold() {
        // Events wait in the publication log as JSON, and one written by an earlier release is read by this one.
        IncidentOpened stored = json.readValue("""
                {"incidentId":"GUID_13","type":"ROADWORKS","road":{"value":"AP-68"},"kmFrom":30.0,"kmTo":null,
                 "direction":null,"travelDirection":"UNKNOWN","validFrom":"2026-12-17T08:00:00Z",
                 "trafficImpact":"impossible"}
                """, IncidentOpened.class);

        assertThat(stored.junction()).isFalse();
        assertThat(stored.closesRoad()).isTrue();
    }

    @Test
    void saysNothingOfWhatIsAnnouncedAheadUntilItBegins() throws Exception {
        subscribe(allDay());
        // A race that closes the road, published days before: nothing yet.
        IncidentOpened race = new IncidentOpened(
                "GUID_11",
                IncidentType.EVENT,
                RoadCode.valueOf("AP-68"),
                30.0,
                null,
                null,
                TravelDirection.UNKNOWN,
                Instant.now().plus(Duration.ofDays(2)),
                "impossible",
                false,
                null,
                null);
        publish(race);
        awaitHandled("GUID_11");
        assertThat(requests()).isEmpty();

        // The day comes, and the feed still carries it.
        publish(new IncidentStarted(new IncidentOpened(
                "GUID_11",
                IncidentType.EVENT,
                RoadCode.valueOf("AP-68"),
                30.0,
                null,
                null,
                TravelDirection.UNKNOWN,
                Instant.now(),
                "impossible",
                false,
                null,
                null)));
        await(() -> requests().size() == 1);

        assertThat(decrypt(requests().get(0))).contains("\"title\":\"Cortada la AP-68: evento\"");
    }

    @Test
    void staysQuietAboutTheOtherWayOfAStretchTakenOneWay() throws Exception {
        subscribe(new Alert(
                "Bilbao → Gasteiz",
                List.of(new Alert.Leg("AP-68", 0.0, 40.0, TravelDirection.INCREASING)),
                List.of(1, 2, 3, 4, 5, 6, 7),
                LocalTime.MIN,
                LocalTime.MAX,
                true));

        publish(accident("GUID_8", TravelDirection.DECREASING));
        awaitHandled("GUID_8");
        assertThat(requests()).isEmpty();

        publish(accident("GUID_9", TravelDirection.BOTH));
        await(() -> requests().size() == 1);
    }

    @Test
    void forgetsSubscriptionsThePushServiceSaysAreGone() throws Exception {
        pushService.stubFor(
                post(urlPathEqualTo("/push/browser")).willReturn(aResponse().withStatus(410)));
        subscribe(allDay());

        publish(accident("GUID_4"));

        await(() -> jdbc.sql("SELECT count(*) FROM push_subscription")
                        .query(Integer.class)
                        .single()
                == 0);
    }

    @Test
    void acceptsOnlyKnownPushServicesAndValidKeys() {
        assertThat(mvc.post()
                        .uri("/api/v1/push/subscriptions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                        {"endpoint": "http://169.254.169.254/latest/meta-data", "lang": "es", "alerts": [],
                         "keys": {"p256dh": "%s", "auth": "%s"}}
                        """.formatted(WebPushCrypto.base64url(browserPublic), WebPushCrypto.base64url(auth))))
                .hasStatus(HttpStatus.BAD_REQUEST);
        assertThat(mvc.post()
                        .uri("/api/v1/push/subscriptions")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                        {"endpoint": "%s", "lang": "es", "alerts": [], "keys": {"p256dh": "AAAA", "auth": "BBBB"}}
                        """.formatted(endpoint())))
                .hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void changesAndRemovesASubscriptionOnlyWithItsToken() throws Exception {
        Subscribed subscribed = subscribe(allDay());

        assertThat(mvc.put()
                        .uri("/api/v1/push/subscriptions/{id}", subscribed.id())
                        .header(PushController.TOKEN_HEADER, "not-the-token")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"lang\": \"eu\", \"alerts\": []}"))
                .hasStatus(HttpStatus.NOT_FOUND);
        assertThat(mvc.put()
                        .uri("/api/v1/push/subscriptions/{id}", subscribed.id())
                        .header(PushController.TOKEN_HEADER, subscribed.token())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"lang\": \"eu\", \"alerts\": []}"))
                .hasStatus(HttpStatus.NO_CONTENT);
        assertThat(mvc.post()
                        .uri("/api/v1/push/subscriptions/{id}/test", subscribed.id())
                        .header(PushController.TOKEN_HEADER, subscribed.token()))
                .hasStatus(HttpStatus.NO_CONTENT);
        assertThat(decrypt(requests().get(0))).contains("Abisuak aktibatuta daude");
        assertThat(mvc.delete()
                        .uri("/api/v1/push/subscriptions/{id}", subscribed.id())
                        .header(PushController.TOKEN_HEADER, subscribed.token()))
                .hasStatus(HttpStatus.NO_CONTENT);
        assertThat(jdbc.sql("SELECT count(*) FROM push_subscription")
                        .query(Integer.class)
                        .single())
                .isZero();
    }

    @Test
    void takesTheAlertsOfTwentyTripsAndFortyFollowedRoadsButNoMore() throws Exception {
        Subscribed subscribed = subscribe(allDay());

        assertThat(update(subscribed, PushController.MAX_ALERTS)).hasStatus(HttpStatus.NO_CONTENT);
        assertThat(update(subscribed, PushController.MAX_ALERTS + 1)).hasStatus(HttpStatus.BAD_REQUEST);
    }

    private org.springframework.test.web.servlet.assertj.MvcTestResult update(Subscribed subscribed, int alerts)
            throws Exception {
        return mvc.put()
                .uri("/api/v1/push/subscriptions/{id}", subscribed.id())
                .header(PushController.TOKEN_HEADER, subscribed.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(
                        new PushController.SubscriptionUpdate("es", Collections.nCopies(alerts, allDay()))))
                .exchange();
    }

    @Test
    void turnsAwayAClientThatSubscribesTooOften() throws Exception {
        String body = json.writeValueAsString(newSubscription(allDay()));
        for (int i = 0; i < ClientRateLimit.MAX_PER_WINDOW; i++) {
            assertThat(fromOneClient(body)).hasStatus(HttpStatus.CREATED);
        }

        assertThat(fromOneClient(body)).hasStatus(HttpStatus.TOO_MANY_REQUESTS).hasHeader("Retry-After", "3600");
    }

    private org.springframework.test.web.servlet.assertj.MvcTestResult fromOneClient(String body) {
        return mvc.post()
                .uri("/api/v1/push/subscriptions")
                .with(request -> {
                    request.setRemoteAddr("192.0.2.1");
                    return request;
                })
                .contentType(MediaType.APPLICATION_JSON)
                .content(body)
                .exchange();
    }

    private Subscribed subscribe(Alert alert) throws Exception {
        var result = mvc.post()
                .uri("/api/v1/push/subscriptions")
                .contentType(MediaType.APPLICATION_JSON)
                .with(request -> {
                    // Every other test from its own address, so the rate limit never gets in their way.
                    request.setRemoteAddr("10.0.0." + subscriptionsMade++);
                    return request;
                })
                .content(json.writeValueAsString(newSubscription(alert)))
                .exchange();
        assertThat(result).hasStatus(HttpStatus.CREATED);
        return json.readValue(result.getResponse().getContentAsString(), Subscribed.class);
    }

    private PushController.NewSubscription newSubscription(Alert alert) {
        return new PushController.NewSubscription(
                endpoint(),
                new PushController.Keys(WebPushCrypto.base64url(browserPublic), WebPushCrypto.base64url(auth)),
                "es",
                List.of(alert));
    }

    private static Alert allDay() {
        return new Alert(
                "Casa → trabajo",
                List.of(new Alert.Leg("AP-68", 0.0, 40.0, null)),
                List.of(1, 2, 3, 4, 5, 6, 7),
                LocalTime.MIN,
                LocalTime.MAX,
                true);
    }

    private static IncidentOpened accident(String id) {
        return accident(id, TravelDirection.DECREASING);
    }

    private static IncidentOpened accident(String id, TravelDirection direction) {
        return new IncidentOpened(
                id,
                IncidentType.ACCIDENT,
                RoadCode.valueOf("AP-68"),
                30.0,
                null,
                "BILBAO",
                direction,
                Instant.now(),
                "congested",
                false,
                null,
                null);
    }

    private static IncidentOpened roadworks(String id, String trafficImpact, Instant validFrom) {
        return new IncidentOpened(
                id,
                IncidentType.ROADWORKS,
                RoadCode.valueOf("AP-68"),
                30.0,
                null,
                null,
                TravelDirection.UNKNOWN,
                validFrom,
                trafficImpact,
                false,
                null,
                null);
    }

    private void publish(Object event) {
        new TransactionTemplate(transactions).executeWithoutResult(tx -> events.publishEvent(event));
    }

    private static String endpoint() {
        return pushService.baseUrl() + "/push/browser";
    }

    private static List<LoggedRequest> requests() {
        return pushService.findAll(postRequestedFor(urlPathEqualTo("/push/browser")));
    }

    private String decrypt(LoggedRequest request) throws Exception {
        return new String(
                WebPushCrypto.decrypt(request.getBody(), browser.getPrivate(), browserPublic, auth),
                StandardCharsets.UTF_8);
    }

    /**
     * Waits until the listeners are done with every event about an incident. A publication is stored
     * with the transaction that publishes it and deleted when its listener has finished, so none left
     * means that whatever was to be sent has been: waiting a while instead took the listener's first,
     * slow run on a busy machine for silence, or let it run late, after the alerts had changed.
     */
    private void awaitHandled(String incidentId) throws InterruptedException {
        await(() -> beingHandled("%\"" + incidentId + "\"%") == 0);
    }

    /** The events this module's listeners have not finished with, among those that read like a pattern. */
    private long beingHandled(String event) {
        return jdbc.sql("""
                        SELECT count(*) FROM event_publication
                        WHERE listener_id LIKE '%AlertDispatcher%' AND serialized_event LIKE :event
                        """).param("event", event).query(Long.class).single();
    }

    private static void await(BooleanSupplier condition) throws InterruptedException {
        for (int i = 0; i < 100 && !condition.getAsBoolean(); i++) {
            Thread.sleep(50);
        }
        assertThat(condition.getAsBoolean()).as("condition within five seconds").isTrue();
    }

    record Subscribed(String id, String token) {}
}
