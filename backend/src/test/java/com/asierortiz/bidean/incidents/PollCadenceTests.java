package com.asierortiz.bidean.incidents;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Duration;
import java.time.Instant;
import org.junit.jupiter.api.Test;

class PollCadenceTests {

    /** The publisher's time of a publication, at the seconds it keeps: 07:48:38, 07:58:38… */
    static final Instant PUBLISHED = Instant.parse("2026-12-14T07:48:38Z");

    /** A publication every ten minutes; every five when that clock says nothing. */
    final PollCadence cadence = new PollCadence(Duration.ofMinutes(10), Duration.ofMinutes(5));

    @Test
    void asksAtOnceTheFirstTime() {
        assertThat(cadence.due(at("07:50:00"), null, null, false)).isTrue();
    }

    @Test
    void waitsUntilTheNextPublicationIsDue() {
        Instant asked = at("07:48:55");

        // Five minutes on, when a steady pace would ask again for what cannot have changed.
        assertThat(cadence.due(at("07:53:55"), PUBLISHED, asked, false)).isFalse();
        // The next one is written at 07:58:38, and what serves it keeps the one before a little longer.
        assertThat(cadence.due(at("07:58:40"), PUBLISHED, asked, false)).isFalse();
        assertThat(cadence.due(at("07:58:57"), PUBLISHED, asked, false)).isFalse();
        assertThat(cadence.due(at("07:58:58"), PUBLISHED, asked, false)).isTrue();
    }

    @Test
    void asksAtEveryTickWhileAPublicationIsDueAndHasNotCome() {
        // Asked at 07:58:58 and given the publication of 07:48 again.
        assertThat(cadence.due(at("07:59:18"), PUBLISHED, at("07:58:58"), false))
                .isTrue();
        assertThat(cadence.due(at("08:00:38"), PUBLISHED, at("08:00:18"), false))
                .isTrue();
    }

    @Test
    void goesBackToTheSlowPaceOnceThePublisherIsLate() {
        // Two minutes past the moment it was due, and still the publication of 07:48.
        Instant asked = at("08:00:38");

        assertThat(cadence.due(at("08:00:58"), PUBLISHED, asked, false)).isFalse();
        assertThat(cadence.due(at("08:05:37"), PUBLISHED, asked, false)).isFalse();
        assertThat(cadence.due(at("08:05:38"), PUBLISHED, asked, false)).isTrue();
        // As for days from 13:48 on 21 Dec 2026: every five minutes, as it always was.
        Instant daysLater = asked.plus(Duration.ofDays(4));
        assertThat(cadence.due(daysLater.plus(Duration.ofMinutes(1)), PUBLISHED, daysLater, false))
                .isFalse();
        assertThat(cadence.due(daysLater.plus(Duration.ofMinutes(5)), PUBLISHED, daysLater, false))
                .isTrue();
    }

    @Test
    void takesUpTheClockAgainWithTheNextPublication() {
        Instant next = PUBLISHED.plus(Duration.ofMinutes(10));

        // Read at 07:58:58: nothing more to ask until the one of 08:08:38 is due.
        assertThat(cadence.due(at("07:59:18"), next, at("07:58:58"), false)).isFalse();
        assertThat(cadence.due(at("08:08:58"), next, at("07:58:58"), false)).isTrue();
    }

    @Test
    void asksAtTheSlowPaceAfterAReadThatFailed() {
        // Due, but the feed did not answer twenty seconds ago: it is not asked at every tick.
        Instant asked = at("07:58:58");

        assertThat(cadence.due(at("07:59:18"), PUBLISHED, asked, true)).isFalse();
        assertThat(cadence.due(at("08:03:58"), PUBLISHED, asked, true)).isTrue();
    }

    @Test
    void asksAFeedWithNoClockAtTheSlowPaceAlone() {
        // The end-to-end stack's feed says "now" at every answer, and is asked every three seconds.
        PollCadence steady = new PollCadence(Duration.ZERO, Duration.ofSeconds(3));
        Instant asked = at("07:50:00");

        assertThat(steady.due(at("07:50:02"), asked, asked, false)).isFalse();
        assertThat(steady.due(at("07:50:03"), asked, asked, false)).isTrue();
    }

    private static Instant at(String time) {
        return Instant.parse("2026-12-14T" + time + "Z");
    }
}
