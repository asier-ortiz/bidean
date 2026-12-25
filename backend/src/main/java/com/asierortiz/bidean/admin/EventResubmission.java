package com.asierortiz.bidean.admin;

import java.time.Clock;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.modulith.events.IncompleteEventPublications;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Delivers again, unasked, the module events a listener did not finish with: it failed (the push
 * service or the database did not answer), or the server stopped halfway. Until now they waited for
 * someone to see their number in the admin area and press the button.
 *
 * <p>An event is news for a while only. One that has waited an hour is dropped: the alerts look at
 * what is in force every minute, whatever became of the event that would have told them, and the pages
 * it would tell have long since read the incidents again. Dropping also keeps an event no listener
 * will ever take from being tried for ever.
 *
 * <p>One event is not taken from here: given to its listener a second time and never picked up. The
 * events' registry calls that one failed after five minutes ({@code
 * spring.modulith.events.staleness.resubmitted}), and from then on it is delivered again like the rest.
 */
@Component
class EventResubmission {

    private static final Logger log = LoggerFactory.getLogger(EventResubmission.class);

    /** A listener may still be at work on anything younger. */
    static final Duration WAITED = Duration.ofMinutes(1);

    static final Duration TOO_LATE = Duration.ofHours(1);

    private final IncompleteEventPublications events;
    private final JdbcClient jdbc;
    private final Clock clock;

    EventResubmission(IncompleteEventPublications events, JdbcClient jdbc, Clock clock) {
        this.events = events;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /** Soon after a start, for what the last stop left halfway, and every few minutes from then on. */
    @Scheduled(
            initialDelayString = "${bidean.events.resubmit-after-start}",
            fixedDelayString = "${bidean.events.resubmit-interval}")
    void resubmit() {
        int dropped = jdbc.sql(
                        "DELETE FROM event_publication WHERE completion_date IS NULL AND publication_date < :before")
                .param("before", OffsetDateTime.ofInstant(clock.instant().minus(TOO_LATE), ZoneOffset.UTC))
                .update();
        if (dropped > 0) {
            log.warn("Dropped {} module events that had waited over an hour for their listener", dropped);
        }
        try {
            events.resubmitIncompletePublicationsOlderThan(WAITED);
        } catch (RuntimeException e) {
            log.warn("Module events not resubmitted; tried again in a few minutes", e);
        }
    }
}
