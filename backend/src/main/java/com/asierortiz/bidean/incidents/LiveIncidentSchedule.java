package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.feeds.FeedUnavailableException;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Asks the live feed for each publication as it comes. It looks at the clock every few seconds and
 * asks only when {@link PollCadence} says a publication is due, or that it is time to ask anyway.
 */
@Component
class LiveIncidentSchedule {

    private static final Logger log = LoggerFactory.getLogger(LiveIncidentSchedule.class);

    private final LiveIncidentIngestion ingestion;
    private final PollCadence cadence;
    private final Clock clock;
    private volatile @Nullable Instant lastAsked;
    private volatile boolean failed;

    LiveIncidentSchedule(
            LiveIncidentIngestion ingestion,
            @Value("${bidean.incidents.publishes-every}") Duration publishesEvery,
            @Value("${bidean.incidents.poll-interval}") Duration slow,
            Clock clock) {
        this.ingestion = ingestion;
        this.cadence = new PollCadence(publishesEvery, slow);
        this.clock = clock;
    }

    @Scheduled(
            fixedDelayString = "${bidean.incidents.poll-tick}",
            initialDelayString = "${bidean.incidents.initial-delay:10s}")
    void poll() {
        Instant now = clock.instant();
        if (!cadence.due(now, ingestion.lastPublication(), lastAsked, failed)) {
            return;
        }
        lastAsked = now;
        try {
            ingestion.ingest();
            failed = false;
        } catch (FeedUnavailableException e) {
            // Already recorded in the feed status; asked again at the slow pace.
            failed = true;
            log.warn("Live incidents not refreshed: {}", e.getMessage());
        }
    }
}
