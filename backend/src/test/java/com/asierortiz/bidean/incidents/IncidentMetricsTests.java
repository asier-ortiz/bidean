package com.asierortiz.bidean.incidents;

import static com.asierortiz.bidean.incidents.Situations.accident;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import com.asierortiz.bidean.incidents.IncidentReconciler.Reconciliation;
import io.micrometer.core.instrument.Timer;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.Test;

class IncidentMetricsTests {

    /** The publisher's time of the publication an incident is first seen in. */
    static final Instant SEEN = Instant.parse("2026-12-14T07:58:38Z");

    final SimpleMeterRegistry registry = new SimpleMeterRegistry();
    final IncidentMetrics metrics = new IncidentMetrics(registry, mock(IncidentRepository.class));

    @Test
    void timesHowLongAfterItBeganAnAccidentWasFirstSeen() {
        Incident sevenMinutesOld = Incident.open(accident("A", 1, SEEN.minus(Duration.ofMinutes(7))), SEEN);
        Incident threeMinutesOld = Incident.open(accident("B", 1, SEEN.minus(Duration.ofMinutes(3))), SEEN);

        metrics.applied(opened(sevenMinutesOld, threeMinutesOld));

        assertThat(lagOfAccidents().count()).isEqualTo(2);
        assertThat(lagOfAccidents().totalTime(TimeUnit.MINUTES)).isEqualTo(10.0);
        assertThat(lagOfAccidents().max(TimeUnit.MINUTES)).isEqualTo(7.0);
    }

    @Test
    void leavesOutWhatSaysNothingOfHowLateAPublicationIs() {
        // First seen three hours after it began: Bidean had just started, or the feed had been silent.
        Incident longThere = Incident.open(accident("C", 1, SEEN.minus(Duration.ofHours(3))), SEEN);
        // Its start is later than its first sighting: the publisher has edited it.
        Incident edited = Incident.open(accident("D", 1, SEEN.plus(Duration.ofMinutes(4))), SEEN);
        // It came back after clearing: it was first seen long before this publication.
        Incident back =
                Incident.open(accident("E", 1, SEEN.minus(Duration.ofMinutes(40))), SEEN.minus(Duration.ofMinutes(30)));
        back.reopen(accident("E", 2, SEEN.minus(Duration.ofMinutes(40))), SEEN);
        // Works announced days ahead have no start to be late for.
        Incident works = Incident.open(Situations.worksAlongTheGi20("F"), SEEN);

        metrics.applied(opened(longThere, edited, back, works));

        assertThat(lagOfAccidents().count()).isZero();
        assertThat(registry.find("bidean.incidents.publication.lag")
                        .tag("type", "roadworks")
                        .timer())
                .isNull();
    }

    @Test
    void showsEveryKindItTimesFromTheStart() {
        // Registered up front, so that the dashboard draws a line at nothing rather than no line.
        assertThat(registry.find("bidean.incidents.publication.lag").timers())
                .extracting(timer -> timer.getId().getTag("type"))
                .containsExactlyInAnyOrder("accident", "breakdown", "obstruction", "congestion");
    }

    private Timer lagOfAccidents() {
        return registry.get("bidean.incidents.publication.lag")
                .tag("type", "accident")
                .timer();
    }

    private static Reconciliation opened(Incident... incidents) {
        return new Reconciliation(List.of(incidents), List.of(), List.of());
    }
}
