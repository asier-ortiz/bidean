package com.asierortiz.bidean.cameras;

import com.asierortiz.bidean.feeds.FeedUnavailableException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
class CameraSchedule {

    private static final Logger log = LoggerFactory.getLogger(CameraSchedule.class);

    private final CameraIngestion ingestion;
    private final CameraSnapshots snapshots;

    CameraSchedule(CameraIngestion ingestion, CameraSnapshots snapshots) {
        this.ingestion = ingestion;
        this.snapshots = snapshots;
    }

    /** Cameras are added or moved a few times a year; once a day is plenty, plus once at startup. */
    @Scheduled(
            fixedDelayString = "${bidean.cameras.refresh-interval}",
            initialDelayString = "${bidean.cameras.initial-delay:20s}")
    void refresh() {
        try {
            ingestion.refresh();
        } catch (FeedUnavailableException e) {
            log.warn("Cameras not refreshed: {}", e.getMessage());
        }
        // At startup, the cameras' snapshot times right away rather than at the first check.
        snapshots.check();
    }
}
