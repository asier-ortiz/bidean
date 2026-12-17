package com.asierortiz.bidean.cameras;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * When each camera last published a snapshot, from its image's Last-Modified. Publishers do so far
 * less often than every minute: in December 2026 the Provincial Council of Bizkaia's cameras every
 * four minutes, the Basque Government's every ten to twenty, and 28 of the 200 cameras had published
 * nothing for over a day, seven of them since 2020. A HEAD request per camera every couple of minutes
 * (no image is downloaded) keeps the age the web shows of each snapshot close to true, and tells the
 * cameras that have stopped.
 */
@Component
class CameraSnapshots {

    private static final Logger log = LoggerFactory.getLogger(CameraSnapshots.class);

    /** A camera that has published nothing for this long has stopped: the web leaves it out. */
    static final Duration SILENT_AFTER = Duration.ofDays(1);

    private final CameraRepository cameras;
    private final CameraImages images;
    private final JdbcClient jdbc;
    private final Clock clock;

    CameraSnapshots(CameraRepository cameras, CameraImages images, JdbcClient jdbc, Clock clock) {
        this.cameras = cameras;
        this.images = images;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /** Asks every camera's publisher when its latest snapshot was taken; one at a time, unhurried. */
    @Scheduled(
            fixedDelayString = "${bidean.cameras.snapshot-interval}",
            initialDelayString = "${bidean.cameras.snapshot-interval}")
    void check() {
        int known = 0;
        for (Camera camera : cameras.findAll()) {
            if (camera.imageUrl() != null) {
                var at = images.lastModified(camera.imageUrl());
                if (at.isPresent()) {
                    record(camera.id(), at.get());
                    known++;
                }
            }
        }
        log.debug("Camera snapshots checked: {} known, {} silent for over a day", known, silent());
    }

    /** Records a snapshot's time; only ever forward, as a publisher's servers may disagree a little. */
    void record(String cameraId, Instant at) {
        jdbc.sql("UPDATE camera SET image_at = :at WHERE id = :id AND (image_at IS NULL OR image_at < :at)")
                .param("at", OffsetDateTime.ofInstant(at, ZoneOffset.UTC))
                .param("id", cameraId)
                .update();
    }

    private int silent() {
        return jdbc.sql("SELECT count(*) FROM camera WHERE image_at < :since")
                .param("since", OffsetDateTime.ofInstant(clock.instant().minus(SILENT_AFTER), ZoneOffset.UTC))
                .query(Integer.class)
                .single();
    }
}
