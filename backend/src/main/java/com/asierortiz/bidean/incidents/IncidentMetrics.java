package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.shared.IncidentType;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;
import java.time.Duration;
import java.util.EnumMap;
import java.util.Map;
import org.springframework.stereotype.Component;

/**
 * {@code bidean.incidents.active}: incidents active now. {@code bidean.incidents.changes}: incidents
 * opened, updated and cleared by each applied publication. {@code bidean.incidents.publication.lag}:
 * how long after it began an accident, a breakdown, an obstacle or a queue was first seen in a
 * publication, which is how late the pages and the alerts hear of it.
 */
@Component
class IncidentMetrics {

    /**
     * First seen this long after it began, an incident was not waiting on its publisher: Bidean was
     * not reading (it had just started, or the feed had been silent), and that wait measures nothing.
     */
    static final Duration LAG_MEASURED_UNDER = Duration.ofHours(1);

    private final Counter opened;
    private final Counter updated;
    private final Counter cleared;
    private final Map<IncidentType, Timer> lags = new EnumMap<>(IncidentType.class);

    IncidentMetrics(MeterRegistry registry, IncidentRepository incidents) {
        Gauge.builder("bidean.incidents.active", () -> incidents.countByStatus(IncidentStatus.ACTIVE))
                .description("Incidents active now, in force or announced")
                .register(registry);
        this.opened = changes(registry, "opened");
        this.updated = changes(registry, "updated");
        this.cleared = changes(registry, "cleared");
        // Works and events are announced ahead, and the weather has no moment it began at: only what
        // nobody plans has a start to be late for.
        for (IncidentType type : new IncidentType[] {
            IncidentType.ACCIDENT, IncidentType.BREAKDOWN, IncidentType.OBSTRUCTION, IncidentType.CONGESTION
        }) {
            lags.put(
                    type,
                    Timer.builder("bidean.incidents.publication.lag")
                            .description("From an unplanned incident's start to the first publication it was seen in")
                            .tag("type", type.name().toLowerCase(java.util.Locale.ROOT))
                            .publishPercentileHistogram()
                            .minimumExpectedValue(Duration.ofSeconds(30))
                            .maximumExpectedValue(LAG_MEASURED_UNDER)
                            .register(registry));
        }
    }

    void applied(IncidentReconciler.Reconciliation result) {
        opened.increment(result.opened().size());
        updated.increment(result.updated().size());
        cleared.increment(result.cleared().size());
        result.opened().forEach(this::firstSeen);
    }

    /**
     * How long after it began an incident was first seen. One that came back after clearing was first
     * seen long ago, and one whose start is later than its first sighting was announced ahead or had
     * its start edited: neither says how late a publication is.
     */
    private void firstSeen(Incident incident) {
        Timer lag = lags.get(incident.type());
        if (lag == null || !incident.firstSeenAt().equals(incident.lastSeenAt())) {
            return;
        }
        Duration waited = Duration.between(incident.validFrom(), incident.firstSeenAt());
        if (!waited.isNegative() && waited.compareTo(LAG_MEASURED_UNDER) < 0) {
            lag.record(waited);
        }
    }

    private static Counter changes(MeterRegistry registry, String kind) {
        return Counter.builder("bidean.incidents.changes")
                .description("Incidents opened, updated and cleared by the live feed")
                .tag("kind", kind)
                .register(registry);
    }
}
