package com.asierortiz.bidean.history;

import java.time.Duration;
import java.time.LocalDate;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * @param backfillFrom first day to import; the Traffic Directorate's history is nearly empty before May
 *     2021
 * @param backfillOnStartup import from {@code backfillFrom} to yesterday when the application starts,
 *     resuming an interrupted import; a completed one is not repeated
 * @param pollInterval how often the last two days are imported again, for new and edited incidents
 * @param requestDelay pause between page requests: the backfill reads tens of thousands of pages from a
 *     public API
 * @param chunkSize incidents written per transaction; the import's position is saved with each one
 */
@ConfigurationProperties("bidean.history")
record HistoryProperties(
        LocalDate backfillFrom,
        boolean backfillOnStartup,
        Duration pollInterval,
        Duration requestDelay,
        @DefaultValue("200") int chunkSize) {}
