package com.asierortiz.bidean.admin;

import static org.assertj.core.api.Assertions.assertThat;

import com.asierortiz.bidean.TestcontainersConfiguration;
import com.asierortiz.bidean.alerts.AlertStatistics;
import com.asierortiz.bidean.feeds.FeedHealth;
import com.asierortiz.bidean.history.HistoryAdministration;
import com.asierortiz.bidean.live.LiveStreams;
import java.util.List;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.BooleanSupplier;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.modulith.events.ApplicationModuleListener;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** Module events whose listener did not finish, delivered again without anyone asking. */
@ApplicationModuleTest
@Import({TestcontainersConfiguration.class, EventResubmissionTests.Listening.class})
class EventResubmissionTests {

    /** How often the listener has been given an event, and whether it fails with it. */
    static final AtomicInteger HEARD = new AtomicInteger();

    static volatile boolean failing;

    record Happened(String what) {}

    static class Listener {

        @ApplicationModuleListener
        void on(Happened event) {
            HEARD.incrementAndGet();
            if (failing) {
                throw new IllegalStateException("The push service does not answer");
            }
        }
    }

    @TestConfiguration
    static class Listening {

        @Bean
        Listener listener() {
            return new Listener();
        }
    }

    @MockitoBean
    FeedHealth feeds;

    @MockitoBean
    HistoryAdministration history;

    @MockitoBean
    LiveStreams live;

    @MockitoBean
    AlertStatistics alerts;

    @Autowired
    EventResubmission resubmission;

    @Autowired
    ApplicationEventPublisher publisher;

    @Autowired
    PlatformTransactionManager transactions;

    @Autowired
    JdbcClient jdbc;

    @BeforeEach
    void startWithNothingWaiting() {
        jdbc.sql("DELETE FROM event_publication").update();
        HEARD.set(0);
        failing = false;
    }

    @Test
    void deliversAgainAnEventItsListenerFailedWith() throws InterruptedException {
        failing = true;
        publish("An incident opened");
        await(() -> statuses().equals(List.of("FAILED")));

        // Under a minute old: its listener may still be at work on it.
        resubmission.resubmit();
        Thread.sleep(300);
        assertThat(HEARD).hasValue(1);

        failing = false;
        waitedFor("2 minutes");
        resubmission.resubmit();

        await(() -> statuses().isEmpty());
        assertThat(HEARD).hasValue(2);
    }

    @ParameterizedTest
    @ValueSource(strings = {"PUBLISHED", "PROCESSING"})
    void deliversAgainAnEventTheServerStoppedHalfwayThrough(String leftAs) throws InterruptedException {
        failing = true;
        publish("An incident opened");
        await(() -> statuses().equals(List.of("FAILED")));
        // As a stop leaves it: stored and not yet taken, or taken by a listener that never finished.
        jdbc.sql("UPDATE event_publication SET status = :status")
                .param("status", leftAs)
                .update();

        failing = false;
        waitedFor("2 minutes");
        resubmission.resubmit();

        await(() -> statuses().isEmpty());
        assertThat(HEARD).hasValue(2);
    }

    @Test
    void keepsAnEventThatFailsAgainForTheNextTime() throws InterruptedException {
        failing = true;
        publish("An incident opened");
        await(() -> statuses().equals(List.of("FAILED")));

        waitedFor("2 minutes");
        resubmission.resubmit();

        await(() -> HEARD.get() == 2 && statuses().equals(List.of("FAILED")));
    }

    @Test
    void dropsAnEventThatHasWaitedAnHourWithoutGivingItToItsListener() throws InterruptedException {
        failing = true;
        publish("An incident opened");
        await(() -> statuses().equals(List.of("FAILED")));

        failing = false;
        waitedFor("61 minutes");
        resubmission.resubmit();

        assertThat(statuses()).isEmpty();
        Thread.sleep(300);
        assertThat(HEARD).hasValue(1);
    }

    private List<String> statuses() {
        return jdbc.sql("SELECT status FROM event_publication")
                .query(String.class)
                .list();
    }

    /** Makes the events that wait as old as if they had waited this long. */
    private void waitedFor(String time) {
        jdbc.sql("UPDATE event_publication SET publication_date = publication_date - CAST(:time AS interval),"
                        + " last_resubmission_date = last_resubmission_date - CAST(:time AS interval)")
                .param("time", time)
                .update();
    }

    private void publish(String what) {
        new TransactionTemplate(transactions).executeWithoutResult(tx -> publisher.publishEvent(new Happened(what)));
    }

    private static void await(BooleanSupplier condition) throws InterruptedException {
        for (int i = 0; i < 100 && !condition.getAsBoolean(); i++) {
            Thread.sleep(50);
        }
        assertThat(condition.getAsBoolean()).as("condition within five seconds").isTrue();
    }
}
