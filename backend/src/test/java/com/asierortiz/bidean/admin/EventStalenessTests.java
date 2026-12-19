package com.asierortiz.bidean.admin;

import static org.assertj.core.api.Assertions.assertThat;

import com.asierortiz.bidean.TestcontainersConfiguration;
import com.asierortiz.bidean.alerts.AlertStatistics;
import com.asierortiz.bidean.feeds.FeedHealth;
import com.asierortiz.bidean.history.HistoryAdministration;
import com.asierortiz.bidean.live.LiveStreams;
import java.util.List;
import java.util.function.BooleanSupplier;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * The one event {@link EventResubmission} cannot take by itself: given to its listener a second time
 * and never taken, as when the server stops in between. The events' own registry calls it failed once
 * it has waited long enough ({@code spring.modulith.events.staleness.resubmitted}), on a schedule of
 * its own, which is why scheduling is on here and the wait is cut to a second.
 */
@ApplicationModuleTest
@Import({TestcontainersConfiguration.class, EventResubmissionTests.Listening.class})
@TestPropertySource(
        properties = {
            "bidean.scheduling.enabled=true",
            "bidean.events.resubmit-after-start=1h",
            "spring.modulith.events.staleness.resubmitted=1s",
            "spring.modulith.events.staleness.check-interval=200ms"
        })
class EventStalenessTests {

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

    @Test
    void deliversAgainAnEventResubmittedAndNeverTaken() throws InterruptedException {
        jdbc.sql("DELETE FROM event_publication").update();
        EventResubmissionTests.HEARD.set(0);
        EventResubmissionTests.failing = true;
        new TransactionTemplate(transactions)
                .executeWithoutResult(
                        tx -> publisher.publishEvent(new EventResubmissionTests.Happened("An incident opened")));
        await(() -> statuses().equals(List.of("FAILED")));
        jdbc.sql("UPDATE event_publication SET status = 'RESUBMITTED',"
                        + " publication_date = publication_date - interval '10 minutes',"
                        + " last_resubmission_date = last_resubmission_date - interval '10 minutes'")
                .update();

        // Left alone, it is failed again: nobody took it.
        await(() -> statuses().equals(List.of("FAILED")));

        EventResubmissionTests.failing = false;
        resubmission.resubmit();

        await(() -> statuses().isEmpty());
        assertThat(EventResubmissionTests.HEARD).hasValue(2);
    }

    private List<String> statuses() {
        return jdbc.sql("SELECT status FROM event_publication")
                .query(String.class)
                .list();
    }

    private static void await(BooleanSupplier condition) throws InterruptedException {
        for (int i = 0; i < 100 && !condition.getAsBoolean(); i++) {
            Thread.sleep(50);
        }
        assertThat(condition.getAsBoolean()).as("condition within five seconds").isTrue();
    }
}
