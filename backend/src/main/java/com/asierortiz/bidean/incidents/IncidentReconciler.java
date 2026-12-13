package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.feeds.DatexSituation;
import com.asierortiz.bidean.feeds.DatexSnapshot;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.function.Function;

/**
 * Works out what a new DATEX publication changes. Pure logic over the incidents it is given, so every
 * case (new, edited, missing once, gone, back again) is unit-tested without a database.
 */
final class IncidentReconciler {

    /**
     * Absences needed to clear an incident. One missed publication is not enough: a situation can drop
     * out of a single publication while the operator edits it.
     */
    static final int ABSENCES_TO_CLEAR = 2;

    /**
     * @param active incidents currently ACTIVE; they are modified in place
     * @param known looks up an incident by id among the cleared ones, for situations that come back
     */
    Reconciliation reconcile(
            DatexSnapshot snapshot, Collection<Incident> active, Function<String, Optional<Incident>> known) {
        Instant seenAt = snapshot.publishedAt();
        Map<String, Incident> notSeenYet = new LinkedHashMap<>();
        active.forEach(incident -> notSeenYet.put(incident.id(), incident));

        List<Incident> opened = new ArrayList<>();
        List<Incident> updated = new ArrayList<>();
        List<Incident> cleared = new ArrayList<>();

        for (DatexSituation situation : snapshot.situations()) {
            Incident current = notSeenYet.remove(situation.id());
            if (current != null) {
                if (current.seenAgain(situation, seenAt)) {
                    updated.add(current);
                }
                continue;
            }
            Optional<Incident> earlier = known.apply(situation.id());
            if (earlier.isPresent()) {
                earlier.get().reopen(situation, seenAt);
                opened.add(earlier.get());
            } else {
                opened.add(Incident.open(situation, seenAt));
            }
        }

        for (Incident missing : notSeenYet.values()) {
            if (missing.missingFrom(seenAt, ABSENCES_TO_CLEAR)) {
                cleared.add(missing);
            }
        }
        return new Reconciliation(opened, updated, cleared);
    }

    record Reconciliation(List<Incident> opened, List<Incident> updated, List<Incident> cleared) {}
}
