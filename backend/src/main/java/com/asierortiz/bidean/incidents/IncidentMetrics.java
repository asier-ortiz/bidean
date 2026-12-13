package com.asierortiz.bidean.incidents;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import org.springframework.stereotype.Component;

/**
 * {@code bidean.incidents.active}: incidents active now. {@code bidean.incidents.changes}: incidents
 * opened, updated and cleared by each applied publication.
 */
@Component
class IncidentMetrics {

    private final Counter opened;
    private final Counter updated;
    private final Counter cleared;

    IncidentMetrics(MeterRegistry registry, IncidentRepository incidents) {
        Gauge.builder("bidean.incidents.active", () -> incidents.countByStatus(IncidentStatus.ACTIVE))
                .description("Incidents active now, in force or announced")
                .register(registry);
        this.opened = changes(registry, "opened");
        this.updated = changes(registry, "updated");
        this.cleared = changes(registry, "cleared");
    }

    void applied(IncidentReconciler.Reconciliation result) {
        opened.increment(result.opened().size());
        updated.increment(result.updated().size());
        cleared.increment(result.cleared().size());
    }

    private static Counter changes(MeterRegistry registry, String kind) {
        return Counter.builder("bidean.incidents.changes")
                .description("Incidents opened, updated and cleared by the live feed")
                .tag("kind", kind)
                .register(registry);
    }
}
