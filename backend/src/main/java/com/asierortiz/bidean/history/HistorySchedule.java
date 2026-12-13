package com.asierortiz.bidean.history;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Keeps the history current: the backfill once, in the background, after startup, and the last two
 * days every half hour.
 */
@Component
@ConditionalOnBooleanProperty(name = "bidean.scheduling.enabled", matchIfMissing = true)
class HistorySchedule {

    private static final Logger log = LoggerFactory.getLogger(HistorySchedule.class);

    private final HistoryImports imports;
    private final HistoryProperties properties;

    HistorySchedule(HistoryImports imports, HistoryProperties properties) {
        this.imports = imports;
        this.properties = properties;
    }

    @EventListener(ApplicationReadyEvent.class)
    void backfillInBackground() {
        if (properties.backfillOnStartup()) {
            Thread.ofVirtual().name("history-backfill").start(() -> {
                try {
                    imports.recoverInterrupted();
                    imports.backfill(properties.backfillFrom());
                } catch (Exception e) {
                    log.warn("History backfill did not finish; it resumes on the next start", e);
                }
            });
        }
    }

    @Scheduled(
            fixedDelayString = "${bidean.history.poll-interval}",
            initialDelayString = "${bidean.history.initial-delay:2m}")
    void importRecentDays() throws Exception {
        imports.recent();
    }
}
