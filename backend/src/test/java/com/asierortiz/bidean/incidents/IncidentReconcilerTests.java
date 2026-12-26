package com.asierortiz.bidean.incidents;

import static com.asierortiz.bidean.incidents.Situations.accident;
import static com.asierortiz.bidean.incidents.Situations.snapshot;
import static org.assertj.core.api.Assertions.assertThat;

import com.asierortiz.bidean.incidents.IncidentReconciler.Reconciliation;
import com.asierortiz.bidean.shared.TravelDirection;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.Test;

/** Every way a situation can evolve between two publications, without a database. */
class IncidentReconcilerTests {

    static final Instant T0 = Instant.parse("2026-12-12T23:00:00Z");
    static final Instant T1 = T0.plus(Duration.ofMinutes(10));
    static final Instant T2 = T1.plus(Duration.ofMinutes(10));
    static final Instant T3 = T2.plus(Duration.ofMinutes(10));

    final IncidentReconciler reconciler = new IncidentReconciler();

    /** Stands in for the repository: what is active, and what has been cleared. */
    final List<Incident> active = new ArrayList<>();

    final Map<String, Incident> cleared = new HashMap<>();

    @Test
    void opensASituationSeenForTheFirstTime() {
        Reconciliation result = apply(snapshot(T0, accident("A")));

        assertThat(result.opened()).extracting(Incident::id).containsExactly("A");
        Incident incident = result.opened().getFirst();
        assertThat(incident.status()).isEqualTo(IncidentStatus.ACTIVE);
        assertThat(incident.firstSeenAt()).isEqualTo(T0);
        assertThat(incident.openedEvent(TravelDirection.UNKNOWN, null, null).road())
                .hasToString("AP-68");
    }

    @Test
    void ignoresASituationPublishedAgainUnchanged() {
        apply(snapshot(T0, accident("A")));

        Reconciliation result = apply(snapshot(T1, accident("A")));

        assertThat(result.opened()).isEmpty();
        assertThat(result.updated()).isEmpty();
        assertThat(active.getFirst().lastSeenAt()).isEqualTo(T1);
    }

    @Test
    void updatesASituationWhoseVersionChanged() {
        apply(snapshot(T0, accident("A", 1)));

        Reconciliation result = apply(snapshot(T1, accident("A", 2)));

        assertThat(result.updated()).extracting(Incident::version).containsExactly(2);
    }

    @Test
    void keepsASituationMissingFromOnePublication() {
        apply(snapshot(T0, accident("A")));

        Reconciliation result = apply(snapshot(T1));

        assertThat(result.cleared()).isEmpty();
        assertThat(active.getFirst().status()).isEqualTo(IncidentStatus.ACTIVE);
        assertThat(active.getFirst().missingSince()).isEqualTo(T1);
    }

    @Test
    void clearsASituationMissingFromTwoPublicationsAsOfTheFirstOne() {
        apply(snapshot(T0, accident("A")));
        apply(snapshot(T1));

        Reconciliation result = apply(snapshot(T2));

        assertThat(result.cleared()).extracting(Incident::id).containsExactly("A");
        Incident incident = result.cleared().getFirst();
        assertThat(incident.status()).isEqualTo(IncidentStatus.CLEARED);
        assertThat(incident.clearedAt()).isEqualTo(T1);
        assertThat(incident.clearedEvent().duration()).isEqualTo(Duration.between(Situations.STARTED, T1));
    }

    @Test
    void forgetsAnAbsenceWhenTheSituationComesBackInTime() {
        apply(snapshot(T0, accident("A")));
        apply(snapshot(T1));
        apply(snapshot(T2, accident("A")));

        Reconciliation result = apply(snapshot(T3));

        assertThat(result.cleared()).isEmpty();
        assertThat(active.getFirst().missingSince()).isEqualTo(T3);
    }

    @Test
    void reopensAClearedSituationThatComesBack() {
        apply(snapshot(T0, accident("A")));
        apply(snapshot(T1));
        apply(snapshot(T2));

        Reconciliation result = apply(snapshot(T3, accident("A")));

        assertThat(result.opened()).extracting(Incident::id).containsExactly("A");
        assertThat(result.opened().getFirst().status()).isEqualTo(IncidentStatus.ACTIVE);
        assertThat(result.opened().getFirst().clearedAt()).isNull();
    }

    /** Applies a publication the way the ingestion does, then keeps the active and cleared sets up to date. */
    private Reconciliation apply(com.asierortiz.bidean.feeds.DatexSnapshot snapshot) {
        Reconciliation result =
                reconciler.reconcile(snapshot, List.copyOf(active), id -> Optional.ofNullable(cleared.remove(id)));
        active.addAll(result.opened());
        active.removeAll(result.cleared());
        result.cleared().forEach(incident -> cleared.put(incident.id(), incident));
        return result;
    }
}
