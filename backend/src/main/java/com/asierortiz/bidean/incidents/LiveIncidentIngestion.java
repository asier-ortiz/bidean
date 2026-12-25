package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.feeds.DatexFeed;
import com.asierortiz.bidean.feeds.DatexSnapshot;
import com.asierortiz.bidean.history.KilometreAnchors;
import com.asierortiz.bidean.incidents.IncidentReconciler.Reconciliation;
import com.asierortiz.bidean.shared.RoadCode;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;
import java.util.stream.Stream;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.Point;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Reads the live feed and applies it to the stored incidents, publishing what changed. Where the feed
 * gives an incident's coordinates, it also tells the kilometre index where that kilometre lies.
 */
@Service
class LiveIncidentIngestion {

    private static final Logger log = LoggerFactory.getLogger(LiveIncidentIngestion.class);

    /**
     * On the first run after a start there is no last publication to count from: what began in the
     * publication's last minutes has begun "since". Listeners that notify people do so once.
     */
    static final Duration FIRST_RUN_LOOKS_BACK = Duration.ofMinutes(15);

    private final DatexFeed feed;
    private final IncidentRepository incidents;
    private final ApplicationEventPublisher events;
    private final TransactionTemplate transaction;
    private final IncidentMetrics metrics;
    private final IncidentPlaces places;
    private final KilometreAnchors anchors;
    private final IncidentReconciler reconciler = new IncidentReconciler();
    private final AtomicReference<@Nullable Instant> lastPublication = new AtomicReference<>();

    LiveIncidentIngestion(
            DatexFeed feed,
            IncidentRepository incidents,
            ApplicationEventPublisher events,
            PlatformTransactionManager transactions,
            IncidentMetrics metrics,
            IncidentPlaces places,
            KilometreAnchors anchors) {
        this.feed = feed;
        this.incidents = incidents;
        this.events = events;
        this.transaction = new TransactionTemplate(transactions);
        this.metrics = metrics;
        this.places = places;
        this.anchors = anchors;
    }

    /** The publisher's time of the publication last applied; null until one has been, since the start. */
    @Nullable Instant lastPublication() {
        return lastPublication.get();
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
        Reconciliation result = transaction.execute(tx -> apply(snapshot, previous));
        lastPublication.set(snapshot.publishedAt());
        if (result != null) {
            metrics.applied(result);
        }
        return Optional.ofNullable(result);
    }

    private Reconciliation apply(DatexSnapshot snapshot, @Nullable Instant previous) {
        List<Incident> active = incidents.findByStatus(IncidentStatus.ACTIVE);
        Reconciliation result = reconciler.reconcile(snapshot, active, incidents::findById);
        incidents.saveAll(result.opened());
        Stream.concat(result.opened().stream(), result.updated().stream())
                .forEach(incident -> anchor(incident, snapshot.publishedAt()));

        // Published inside the transaction: Spring Modulith stores them with it, so a listener that
        // fails or a crash before delivery does not lose an event.
        result.opened().forEach(incident -> events.publishEvent(places.opened(incident)));
        result.updated()
                .forEach(incident -> events.publishEvent(new IncidentUpdated(incident.id(), incident.version())));
        result.cleared().forEach(incident -> events.publishEvent(incident.clearedEvent()));
        // Announced ahead and begun since the last publication: news now, not when they were announced.
        Instant since = previous != null ? previous : snapshot.publishedAt().minus(FIRST_RUN_LOOKS_BACK);
        active.stream()
                .filter(incident -> incident.status() == IncidentStatus.ACTIVE)
                .filter(incident -> incident.firstSeenAt().isBefore(incident.validFrom()))
                .filter(incident -> incident.validFrom().isAfter(since)
                        && !incident.validFrom().isAfter(snapshot.publishedAt()))
                .forEach(incident -> events.publishEvent(new IncidentStarted(places.opened(incident))));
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

    /**
     * Where the feed places an incident's kilometres, when it gives its coordinates: a point at its
     * kilometre, a stretch at both ends (published stretches run from their first kilometre to their
     * last). A point given with a stretch of kilometres could lie anywhere along it, so it places none.
     */
    private void anchor(Incident incident, Instant seenAt) {
        RoadCode road = incident.road();
        Double from = incident.kmFrom();
        Double to = incident.kmTo();
        Geometry geometry = incident.geometry();
        if (road == null || from == null || geometry == null) {
            return;
        }
        if (geometry instanceof Point point && to == null) {
            anchors.record(incident.id(), road, from, point, seenAt);
        } else if (geometry instanceof LineString line && to != null && !line.isEmpty()) {
            anchors.record(incident.id(), road, from, line.getStartPoint(), seenAt);
            anchors.record(incident.id(), road, to, line.getEndPoint(), seenAt);
        }
    }
}
