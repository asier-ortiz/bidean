package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.feeds.DatexFeed;
import com.asierortiz.bidean.feeds.DatexSnapshot;
import com.asierortiz.bidean.incidents.IncidentReconciler.Reconciliation;
import java.time.Instant;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/** Reads the live feed and applies it to the stored incidents, publishing what changed. */
@Service
class LiveIncidentIngestion {

    private static final Logger log = LoggerFactory.getLogger(LiveIncidentIngestion.class);

    private final DatexFeed feed;
    private final IncidentRepository incidents;
    private final ApplicationEventPublisher events;
    private final TransactionTemplate transaction;
    private final IncidentMetrics metrics;
    private final TravelDirections directions;
    private final IncidentReconciler reconciler = new IncidentReconciler();
    private final AtomicReference<@Nullable Instant> lastPublication = new AtomicReference<>();

    LiveIncidentIngestion(
            DatexFeed feed,
            IncidentRepository incidents,
            ApplicationEventPublisher events,
            PlatformTransactionManager transactions,
            IncidentMetrics metrics,
            TravelDirections directions) {
        this.feed = feed;
        this.incidents = incidents;
        this.events = events;
        this.transaction = new TransactionTemplate(transactions);
        this.metrics = metrics;
        this.directions = directions;
    }

    /**
     * @return what changed, or empty when the feed has not published anything new since the last run
     * @throws com.asierortiz.bidean.feeds.FeedUnavailableException when the feed cannot be read
     */
    Optional<Reconciliation> ingest() {
        DatexSnapshot snapshot = feed.fetch();
        Instant previous = lastPublication.get();
        if (previous != null && !snapshot.publishedAt().isAfter(previous)) {
            return Optional.empty();
        }
        Reconciliation result = transaction.execute(tx -> apply(snapshot));
        lastPublication.set(snapshot.publishedAt());
        if (result != null) {
            metrics.applied(result);
        }
        return Optional.ofNullable(result);
    }

    private Reconciliation apply(DatexSnapshot snapshot) {
        Reconciliation result =
                reconciler.reconcile(snapshot, incidents.findByStatus(IncidentStatus.ACTIVE), incidents::findById);
        incidents.saveAll(result.opened());

        // Published inside the transaction: Spring Modulith stores them with it, so a listener that
        // fails or a crash before delivery does not lose an event.
        result.opened().forEach(incident -> events.publishEvent(incident.openedEvent(directions.of(incident))));
        result.updated()
                .forEach(incident -> events.publishEvent(new IncidentUpdated(incident.id(), incident.version())));
        result.cleared().forEach(incident -> events.publishEvent(incident.clearedEvent()));
        events.publishEvent(new PublicationApplied(
                snapshot.publishedAt(),
                result.opened().size(),
                result.updated().size(),
                result.cleared().size(),
                incidents.countByStatus(IncidentStatus.ACTIVE)));

        log.info(
                "DATEX publication {}: {} situations, {} opened, {} updated, {} cleared",
                snapshot.publishedAt(),
                snapshot.situations().size(),
                result.opened().size(),
                result.updated().size(),
                result.cleared().size());
        return result;
    }
}
