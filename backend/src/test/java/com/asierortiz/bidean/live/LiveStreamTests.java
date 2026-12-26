package com.asierortiz.bidean.live;

import static org.assertj.core.api.Assertions.assertThat;

import com.asierortiz.bidean.TestcontainersConfiguration;
import com.asierortiz.bidean.incidents.IncidentOpened;
import com.asierortiz.bidean.incidents.PublicationApplied;
import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.shared.TravelDirection;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import java.util.function.Predicate;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest.WebEnvironment;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Import;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * The stream over a real HTTP connection: events published by the incidents module reach a client
 * reading /api/v1/live once the transaction that published them commits.
 */
@ApplicationModuleTest(webEnvironment = WebEnvironment.RANDOM_PORT)
@Import(TestcontainersConfiguration.class)
class LiveStreamTests {

    @LocalServerPort
    int port;

    @Autowired
    ApplicationEventPublisher events;

    @Autowired
    PlatformTransactionManager transactions;

    @Autowired
    LiveBroadcaster broadcaster;

    @Test
    void streamsIncidentChangesAsTheyAreCommitted() throws Exception {
        BlockingQueue<String> lines = new LinkedBlockingQueue<>();
        HttpClient client = HttpClient.newHttpClient();
        HttpRequest request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1/live"))
                .header("Accept", "text/event-stream")
                .build();
        HttpResponse<Stream<String>> response =
                client.sendAsync(request, HttpResponse.BodyHandlers.ofLines()).get(10, TimeUnit.SECONDS);
        Thread.ofVirtual().start(() -> response.body().forEach(lines::add));

        assertThat(response.headers().firstValue("Content-Type"))
                .hasValueSatisfying(type -> assertThat(type).startsWith("text/event-stream"));
        assertThat(lines.poll(5, TimeUnit.SECONDS)).isEqualTo("retry:5000");
        awaitSubscribed();

        new TransactionTemplate(transactions).executeWithoutResult(tx -> {
            events.publishEvent(new IncidentOpened(
                    "GUID_1",
                    IncidentType.ACCIDENT,
                    RoadCode.valueOf("AP-68"),
                    30.0,
                    null,
                    "BILBAO",
                    TravelDirection.DECREASING,
                    Instant.parse("2026-12-13T08:00:00Z"),
                    "congested",
                    false,
                    "Bilbao",
                    "Orozko"));
            events.publishEvent(new PublicationApplied(Instant.parse("2026-12-13T08:05:00Z"), 1, 0, 0, 42));
        });

        // Listeners run in parallel, so the two events may arrive in either order.
        List<String> received = readUntil(
                lines,
                all -> all.contains("event:incident-opened")
                        && all.contains("event:publication")
                        && all.stream().anyMatch(line -> line.contains("GUID_1")));
        assertThat(received)
                .anySatisfy(line -> assertThat(line)
                        .startsWith("data:")
                        .contains("\"id\":\"GUID_1\"")
                        .contains("\"road\":\"AP-68\"")
                        .contains("\"travelDirection\":\"DECREASING\"")
                        .contains("\"kind\":\"incident-opened\""));
    }

    @Test
    void stopsCountingAStreamAsSoonAsItsPageSaysGoodbye() throws Exception {
        int before = broadcaster.size();
        open("a-page-that-will-leave");
        awaitStreams(before + 1);

        HttpResponse<Void> goodbye = post("/api/v1/live/a-page-that-will-leave/close");

        assertThat(goodbye.statusCode()).isEqualTo(204);
        // At once: without the goodbye the stream is counted until a heartbeat fails, 25 seconds apart.
        assertThat(broadcaster.size()).isEqualTo(before);
    }

    @Test
    void countsAReconnectingPageOnce() throws Exception {
        int before = broadcaster.size();
        open("a-page-that-reconnects");
        awaitStreams(before + 1);

        HttpResponse<Stream<String>> again = open("a-page-that-reconnects");

        assertThat(again.statusCode()).isEqualTo(200);
        assertThat(broadcaster.size()).isEqualTo(before + 1);
        post("/api/v1/live/a-page-that-reconnects/close");
    }

    @Test
    void answersAGoodbyeForAnUnknownStreamTheSameWay() throws Exception {
        assertThat(post("/api/v1/live/nobody-has-this-name/close").statusCode()).isEqualTo(204);
    }

    @Test
    void refusesAStreamNameItCouldNotTrust() throws Exception {
        HttpResponse<String> response = HttpClient.newHttpClient()
                .send(
                        HttpRequest.newBuilder(URI.create("http://localhost:" + port + "/api/v1/live?stream=short"))
                                .header("Accept", "text/event-stream, application/problem+json")
                                .build(),
                        HttpResponse.BodyHandlers.ofString());

        assertThat(response.statusCode()).isEqualTo(400);
    }

    @Test
    void turnsAwayAnAddressThatAlreadyHoldsItsShareOfTheStreams() throws Exception {
        for (int i = 0; i < LiveBroadcaster.MAX_PER_CLIENT; i++) {
            broadcaster.subscribe("crowd-" + i, new LiveBroadcasterTests.RecordingSubscriber("203.0.113.7"));
        }
        try {
            // The visitor's address as the reverse proxy passes it on: the server takes it from
            // X-Forwarded-For when the request comes from its own network, as this one does.
            HttpRequest oneMore = HttpRequest.newBuilder(
                            URI.create("http://localhost:" + port + "/api/v1/live?stream=one-more-of-the-crowd"))
                    .header("Accept", "text/event-stream")
                    .header("X-Forwarded-For", "203.0.113.7")
                    .build();

            HttpResponse<String> refused =
                    HttpClient.newHttpClient().send(oneMore, HttpResponse.BodyHandlers.ofString());

            assertThat(refused.statusCode()).isEqualTo(429);
            assertThat(broadcaster.size()).isEqualTo(LiveBroadcaster.MAX_PER_CLIENT);
        } finally {
            for (int i = 0; i < LiveBroadcaster.MAX_PER_CLIENT; i++) {
                broadcaster.close("crowd-" + i);
            }
        }
    }

    private HttpResponse<Stream<String>> open(String stream) throws Exception {
        HttpRequest request = HttpRequest.newBuilder(
                        URI.create("http://localhost:" + port + "/api/v1/live?stream=" + stream))
                .header("Accept", "text/event-stream")
                .build();
        return HttpClient.newHttpClient()
                .sendAsync(request, HttpResponse.BodyHandlers.ofLines())
                .get(10, TimeUnit.SECONDS);
    }

    private HttpResponse<Void> post(String path) throws Exception {
        HttpRequest request = HttpRequest.newBuilder(URI.create("http://localhost:" + port + path))
                .POST(HttpRequest.BodyPublishers.noBody())
                .build();
        return HttpClient.newHttpClient().send(request, HttpResponse.BodyHandlers.discarding());
    }

    private void awaitStreams(int expected) throws InterruptedException {
        for (int i = 0; i < 50 && broadcaster.size() != expected; i++) {
            Thread.sleep(Duration.ofMillis(100));
        }
        assertThat(broadcaster.size()).isEqualTo(expected);
    }

    private void awaitSubscribed() throws InterruptedException {
        for (int i = 0; i < 50 && broadcaster.size() == 0; i++) {
            Thread.sleep(Duration.ofMillis(100));
        }
        assertThat(broadcaster.size()).isPositive();
    }

    /** Collects lines until they satisfy {@code done}, or fails after ten seconds. */
    private static List<String> readUntil(BlockingQueue<String> lines, Predicate<List<String>> done)
            throws InterruptedException {
        List<String> received = new ArrayList<>();
        long deadline = System.nanoTime() + Duration.ofSeconds(10).toNanos();
        while (!done.test(received) && System.nanoTime() < deadline) {
            String line = lines.poll(200, TimeUnit.MILLISECONDS);
            if (line != null) {
                received.add(line);
            }
        }
        assertThat(done.test(received)).as("lines received: %s", received).isTrue();
        return received;
    }
}
