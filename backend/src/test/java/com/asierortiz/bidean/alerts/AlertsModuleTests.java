package com.asierortiz.bidean.alerts;

import static com.github.tomakehurst.wiremock.client.WireMock.aResponse;
import static com.github.tomakehurst.wiremock.client.WireMock.post;
import static com.github.tomakehurst.wiremock.client.WireMock.postRequestedFor;
import static com.github.tomakehurst.wiremock.client.WireMock.urlPathEqualTo;
import static com.github.tomakehurst.wiremock.core.WireMockConfiguration.wireMockConfig;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.anySet;
import static org.mockito.BDDMockito.given;

import com.asierortiz.bidean.TestcontainersConfiguration;
import com.asierortiz.bidean.feeds.FeedHealth;
import com.asierortiz.bidean.incidents.IncidentCleared;
import com.asierortiz.bidean.incidents.IncidentOpened;
import com.asierortiz.bidean.incidents.IncidentsInForce;
import com.asierortiz.bidean.incidents.PublicationApplied;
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
import java.util.regex.Matcher;
import java.util.regex.Pattern;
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
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;
import tools.jackson.databind.json.JsonMapper;

/**
 * Alerts end to end: subscribing over the API, what the incidents module says is in force and the
 * events it publishes, and the encrypted, signed request a push service (WireMock) receives, decrypted
 * with the browser's key.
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

    static final Pattern TITLE = Pattern.compile("\"title\":\"([^\"]*)\"");

    /** Nothing on the roads unless a test says so. */
    @MockitoBean
    IncidentsInForce inForce;

    /** The live feed is fresh unless a test says otherwise. */
    @MockitoBean
    FeedHealth feeds;

    @Autowired
    AlertDispatcher dispatcher;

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
    void tellsOnceOfWhatIsOnTheRoadAndAgainWhenItClears() throws Exception {
        subscribe(allDay());
        onTheRoads(accident("GUID_1"));

        dispatcher.reconcile();
        dispatcher.reconcile();
        assertThat(requests()).hasSize(1);
        publish(new IncidentCleared(
                "GUID_1", IncidentType.ACCIDENT, RoadCode.valueOf("AP-68"), Instant.now(), Duration.ofMinutes(40)));
        await(() -> requests().size() == 2);

        String opened = decrypt(requests().get(0));
        assertThat(opened)
                .contains("\"title\":\"Accidente en la AP-68\"")
                // The town, the kilometre, which way and since when: "desde las 07:12".
                .contains("\"body\":\"Orozko, km 30 · sentido Bilbao · desde la")
                .contains("\"url\":\"/es/carretera/ap-68#incident-GUID_1\"");
        assertThat(decrypt(requests().get(1)))
                .contains("\"title\":\"Despejado en la AP-68: accidente\"")
                .contains("\"body\":\"Ya no figura en los datos de Tráfico\"")
                .contains("\"url\":\"/es/carretera/ap-68#incident-GUID_1\"");
        LoggedRequest request = requests().get(0);
        assertThat(request.getHeader("Content-Encoding")).isEqualTo("aes128gcm");
        assertThat(request.getHeader("TTL")).isEqualTo("3600");
        assertThat(request.getHeader("Authorization")).startsWith("vapid t=").contains(", k=");
    }

    @Test
    void tellsAsItsHoursOpenOfWhatWasAlreadyThere() throws Exception {
        // An accident of forty minutes ago; a breakdown of three hours ago, which may be long over; and
        // works that have closed the road for three days.
        onTheRoads(
                accident("GUID_20", Instant.now().minus(Duration.ofMinutes(40)), "congested"),
                new IncidentOpened(
                        "GUID_21",
                        IncidentType.BREAKDOWN,
                        RoadCode.valueOf("AP-68"),
                        12.0,
                        null,
                        null,
                        TravelDirection.UNKNOWN,
                        Instant.now().minus(Duration.ofHours(3)),
                        "freeFlow",
                        false,
                        null,
                        null),
                roadworks("GUID_22", "impossible", Instant.now().minus(Duration.ofDays(3))));
        subscribe(allDay());

        dispatcher.reconcile();

        // The closed road first. Nothing rang when either began: whoever listens now hears of both.
        assertThat(titles()).containsExactly("Cortada la AP-68: obras", "Accidente en la AP-68");
        // What began days ago is told without an hour.
        assertThat(decrypt(requests().get(0))).contains("\"body\":\"km 30\"");
    }

    @Test
    void staysQuietOutsideItsHoursAndAboutRoadworks() throws Exception {
        LocalTime now = LocalTime.now(ZoneId.of("Europe/Madrid"));
        subscribe(new Alert(
                "Tus carreteras",
                List.of(new Alert.Leg("AP-68", 0.0, 40.0, null)),
                List.of(1, 2, 3, 4, 5, 6, 7),
                now.plusHours(2),
                now.plusHours(3),
                true));
        onTheRoads(accident("GUID_2"));

        dispatcher.reconcile();
        assertThat(requests()).isEmpty();

        subscribe(allDay());
        onTheRoads(roadworks("GUID_3", "freeFlow", Instant.now()));
        dispatcher.reconcile();
        assertThat(requests()).isEmpty();
    }

    @Test
    void tellsOfRoadworksThatCloseTheRoadAndOfTheirEnd() throws Exception {
        subscribe(allDay());
        onTheRoads(roadworks("GUID_10", "impossible", Instant.now()));

        dispatcher.reconcile();
        publish(new IncidentCleared(
                "GUID_10", IncidentType.ROADWORKS, RoadCode.valueOf("AP-68"), Instant.now(), Duration.ofHours(6)));
        await(() -> requests().size() == 2);

        assertThat(decrypt(requests().get(0)))
                .contains("\"title\":\"Cortada la AP-68: obras\"")
                .contains("\"body\":\"km 30 · desde la");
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
        onTheRoads(slipRoad);
        dispatcher.reconcile();

        assertThat(requests()).isEmpty();
    }

    @Test
    void readsAnOpenedIncidentStoredBeforeItSaidWhereItIs() {
        // Events wait in the publication log as JSON, and one written by an earlier release is read by this one.
        IncidentOpened stored = json.readValue("""
                {"incidentId":"GUID_13","type":"ROADWORKS","road":{"value":"AP-68"},"kmFrom":30.0,"kmTo":null,
                 "direction":null,"travelDirection":"UNKNOWN","validFrom":"2026-12-17T08:00:00Z",
                 "trafficImpact":"impossible"}
                """, IncidentOpened.class);

        assertThat(stored.junction()).isFalse();
        assertThat(stored.closesRoad()).isTrue();
        assertThat(stored.towards()).isNull();
        assertThat(stored.town()).isNull();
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

        onTheRoads(accident("GUID_8", TravelDirection.DECREASING));
        dispatcher.reconcile();
        assertThat(requests()).isEmpty();

        onTheRoads(accident("GUID_8", TravelDirection.DECREASING), accident("GUID_9", TravelDirection.BOTH));
        dispatcher.reconcile();
        assertThat(requests()).hasSize(1);
        assertThat(decrypt(requests().get(0))).contains("\"body\":\"Orozko, km 30 · ambos sentidos · desde la");
    }

    @Test
    void saysNothingWhileTheLiveFeedIsStale() throws Exception {
        subscribe(allDay());
        onTheRoads(accident("GUID_15"));

        // What the feed still lists is days old, as from 21 Dec 2026: it may have changed on the roads since.
        given(feeds.liveTrafficStale()).willReturn(true);
        dispatcher.reconcile();
        assertThat(requests()).isEmpty();

        given(feeds.liveTrafficStale()).willReturn(false);
        dispatcher.reconcile();
        assertThat(requests()).hasSize(1);
    }

    @Test
    void saysThatItClearedOnlyWithinItsHours() throws Exception {
        Subscribed subscribed = subscribe(allDay());
        onTheRoads(accident("GUID_14"));
        dispatcher.reconcile();
        assertThat(requests()).hasSize(1);

        // The publisher withdraws the accident once the browser's hours are over, in the small hours say.
        LocalTime now = LocalTime.now(ZoneId.of("Europe/Madrid"));
        assertThat(change(
                        subscribed,
                        new Alert(
                                "Tus carreteras",
                                List.of(new Alert.Leg("AP-68", 0.0, 40.0, null)),
                                List.of(1, 2, 3, 4, 5, 6, 7),
                                now.plusHours(2),
                                now.plusHours(3),
                                true)))
                .hasStatus(HttpStatus.NO_CONTENT);
        publish(new IncidentCleared(
                "GUID_14", IncidentType.ACCIDENT, RoadCode.valueOf("AP-68"), Instant.now(), Duration.ofHours(9)));
        awaitHandled("GUID_14");

        assertThat(requests()).hasSize(1);
    }

    @Test
    void tellsOfThreeAtOnceAndCountsTheRest() throws Exception {
        subscribe(allDay());
        onTheRoads(
                accident("GUID_30"),
                accident("GUID_31"),
                accident("GUID_32"),
                accident("GUID_33"),
                accident("GUID_34"));

        dispatcher.reconcile();
        dispatcher.reconcile();

        assertThat(requests()).hasSize(4);
        assertThat(decrypt(requests().get(3)))
                .contains("\"title\":\"Tus carreteras: 2 incidencias más\"")
                .contains("\"body\":\"AP-68\"")
                .contains("\"url\":\"/es/\"");
    }

    @Test
    void tellsOnceMoreWhenWhatItToldOfComesToCloseTheRoad() throws Exception {
        subscribe(allDay());
        onTheRoads(accident("GUID_40"));
        dispatcher.reconcile();

        onTheRoads(accident("GUID_40", Instant.now(), "impossible"));
        dispatcher.reconcile();
        dispatcher.reconcile();

        assertThat(titles()).containsExactly("Accidente en la AP-68", "Cortada la AP-68: accidente");
    }

    @Test
    void looksAgainAfterEveryPublicationOfTheLiveFeed() throws Exception {
        subscribe(allDay());
        onTheRoads(accident("GUID_50"));

        publish(new PublicationApplied(Instant.now(), 1, 0, 0, 1));

        await(() -> requests().size() == 1);
    }

    @Test
    void forgetsSubscriptionsThePushServiceSaysAreGone() throws Exception {
        pushService.stubFor(
                post(urlPathEqualTo("/push/browser")).willReturn(aResponse().withStatus(410)));
        subscribe(allDay());
        onTheRoads(accident("GUID_4"), accident("GUID_5"));

        dispatcher.reconcile();

        assertThat(jdbc.sql("SELECT count(*) FROM push_subscription")
                        .query(Integer.class)
                        .single())
                .isZero();
        // Gone at the first notification: the second was not tried.
        assertThat(requests()).hasSize(1);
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
        assertThat(decrypt(requests().get(0))).contains("Jakinarazpenak aktibatuta daude");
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
    void tellsOfTheOtherWayInTheHoursOfTheWayBack() throws Exception {
        LocalTime now = LocalTime.now(ZoneId.of("Europe/Madrid"));
        // The way out towards higher kilometres, hours from now; the way back, the other way, now.
        Alert out = new Alert(
                "Tus carreteras",
                List.of(new Alert.Leg("AP-68", null, null, TravelDirection.INCREASING)),
                List.of(1, 2, 3, 4, 5, 6, 7),
                now.plusHours(2),
                now.plusHours(3),
                true);
        Alert back = new Alert(
                "Tus carreteras",
                List.of(new Alert.Leg("AP-68", null, null, TravelDirection.DECREASING)),
                List.of(1, 2, 3, 4, 5, 6, 7),
                LocalTime.MIN,
                LocalTime.MAX,
                true);
        Subscribed subscribed = subscribe(out);
        assertThat(change(subscribed, List.of(out, back))).hasStatus(HttpStatus.NO_CONTENT);

        onTheRoads(accident("GUID_60", TravelDirection.INCREASING));
        dispatcher.reconcile();
        assertThat(requests()).isEmpty();

        onTheRoads(accident("GUID_60", TravelDirection.INCREASING), accident("GUID_61", TravelDirection.DECREASING));
        dispatcher.reconcile();
        assertThat(titles()).containsExactly("Accidente en la AP-68");
        assertThat(decrypt(requests().get(0))).contains("#incident-GUID_61");
    }

    @Test
    void takesTheAlertsOfFortyFollowedRoadsOutAndBackButNoMore() throws Exception {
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
                "Tus carreteras",
                List.of(new Alert.Leg("AP-68", 0.0, 40.0, null)),
                List.of(1, 2, 3, 4, 5, 6, 7),
                LocalTime.MIN,
                LocalTime.MAX,
                true);
    }

    /** What the incidents module says is in force on the roads it is asked about. */
    private void onTheRoads(IncidentOpened... incidents) {
        given(inForce.on(anySet())).willReturn(List.of(incidents));
    }

    /** An accident that has just happened on the AP-68 at km 30, in Orozko, towards Bilbao. */
    private static IncidentOpened accident(String id) {
        return accident(id, TravelDirection.DECREASING);
    }

    private static IncidentOpened accident(String id, TravelDirection direction) {
        return accident(id, direction, Instant.now(), "congested");
    }

    private static IncidentOpened accident(String id, Instant validFrom, String trafficImpact) {
        return accident(id, TravelDirection.DECREASING, validFrom, trafficImpact);
    }

    private static IncidentOpened accident(
            String id, TravelDirection direction, Instant validFrom, String trafficImpact) {
        return new IncidentOpened(
                id,
                IncidentType.ACCIDENT,
                RoadCode.valueOf("AP-68"),
                30.0,
                null,
                "BILBAO",
                direction,
                validFrom,
                trafficImpact,
                false,
                "Bilbao",
                "Orozko");
    }

    /** Works at km 30 of the AP-68, of which the feed names neither a town nor a destination. */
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

    /** The titles of the notifications sent, in the order they were. */
    private List<String> titles() throws Exception {
        List<String> titles = new java.util.ArrayList<>();
        for (LoggedRequest request : requests()) {
            Matcher title = TITLE.matcher(decrypt(request));
            assertThat(title.find()).isTrue();
            titles.add(title.group(1));
        }
        return titles;
    }

    private org.springframework.test.web.servlet.assertj.MvcTestResult change(Subscribed subscribed, Alert alert)
            throws Exception {
        return change(subscribed, List.of(alert));
    }

    private org.springframework.test.web.servlet.assertj.MvcTestResult change(Subscribed subscribed, List<Alert> alerts)
            throws Exception {
        return mvc.put()
                .uri("/api/v1/push/subscriptions/{id}", subscribed.id())
                .header(PushController.TOKEN_HEADER, subscribed.token())
                .contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(new PushController.SubscriptionUpdate("es", alerts)))
                .exchange();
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
