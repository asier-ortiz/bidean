package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.feeds.FeedUnavailableException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
class LiveIncidentSchedule {

    private static final Logger log = LoggerFactory.getLogger(LiveIncidentSchedule.class);

    private final LiveIncidentIngestion ingestion;

    LiveIncidentSchedule(LiveIncidentIngestion ingestion) {
        this.ingestion = ingestion;
    }

    @Scheduled(
            fixedDelayString = "${bidean.incidents.poll-interval}",
            initialDelayString = "${bidean.incidents.initial-delay:10s}")
    void poll() {
        try {
            ingestion.ingest();
        } catch (FeedUnavailableException e) {
            // Already recorded in the feed status; the next poll tries again.
            log.warn("Live incidents not refreshed: {}", e.getMessage());
        }
    }
}
