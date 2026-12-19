package com.asierortiz.bidean.towns;

import com.asierortiz.bidean.feeds.FeedTown;
import com.asierortiz.bidean.feeds.FeedUnavailableException;
import com.asierortiz.bidean.feeds.OpenStreetMapImports;
import com.asierortiz.bidean.feeds.OpenStreetMapImports.Dataset;
import com.asierortiz.bidean.feeds.TownFeed;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Imports the municipalities from OpenStreetMap: at startup when there are none yet, and a month after
 * the last import, checked every night. A failed import keeps the municipalities there were, and says
 * so where the feeds' health is shown.
 */
@Component
class TownImport {

    private static final Logger log = LoggerFactory.getLogger(TownImport.class);

    /**
     * An answer with fewer than this share of the municipalities there were was cut short: municipalities
     * merge or split one at a time, years apart.
     */
    static final double WHOLE = 0.9;

    private final TownFeed feed;
    private final JdbcTownAreas towns;
    private final OpenStreetMapImports outcomes;
    private final Duration refreshAfter;
    private final boolean importOnStartup;
    private final Clock clock;

    TownImport(
            TownFeed feed,
            JdbcTownAreas towns,
            OpenStreetMapImports outcomes,
            @Value("${bidean.towns.refresh-after:30d}") Duration refreshAfter,
            @Value("${bidean.towns.import-on-startup:true}") boolean importOnStartup,
            Clock clock) {
        this.feed = feed;
        this.towns = towns;
        this.outcomes = outcomes;
        this.refreshAfter = refreshAfter;
        this.importOnStartup = importOnStartup;
        this.clock = clock;
    }

    @EventListener(ApplicationReadyEvent.class)
    void loadAndImportIfNone() {
        towns.load();
        if (importOnStartup && towns.count() == 0) {
            Thread.ofVirtual().name("town-import").start(this::importSafely);
        }
    }

    @Scheduled(cron = "${bidean.towns.check-cron:0 45 4 * * *}", zone = "Europe/Madrid")
    void importWhenDue() {
        Instant now = clock.instant();
        boolean due = towns.lastImport()
                .map(last -> last.plus(refreshAfter).isBefore(now))
                .orElse(true);
        if (due) {
            importSafely();
        }
    }

    /** @return how many municipalities there are after the import */
    int importNow() {
        List<FeedTown> found;
        try {
            found = feed.towns();
        } catch (FeedUnavailableException e) {
            outcomes.failed(Dataset.TOWNS, e);
            throw e;
        }
        if (found.size() < WHOLE * towns.count() || found.isEmpty()) {
            log.warn(
                    "OpenStreetMap returned {} municipalities where there were {}; they are kept as they were",
                    found.size(),
                    towns.count());
            outcomes.refused(
                    Dataset.TOWNS,
                    "OpenStreetMap returned " + found.size() + " municipalities where there were " + towns.count());
            return towns.count();
        }
        towns.replace(found, clock.instant());
        towns.load();
        outcomes.succeeded(Dataset.TOWNS);
        log.info("Towns imported from OpenStreetMap: {} municipalities", towns.count());
        return towns.count();
    }

    private void importSafely() {
        try {
            importNow();
        } catch (FeedUnavailableException e) {
            log.warn("Towns not imported; tried again tonight", e);
        }
    }
}
