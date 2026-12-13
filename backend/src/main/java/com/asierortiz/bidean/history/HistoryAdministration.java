package com.asierortiz.bidean.history;

import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.jspecify.annotations.Nullable;

/** The history imports, for the admin area: what ran, and starting one by hand. */
public interface HistoryAdministration {

    /** The latest imports, newest first. */
    List<ImportRun> recentImports(int limit);

    /** Imports a range of days in the background. */
    void importInBackground(LocalDate from, LocalDate to);

    /**
     * @param skipped records that could not be read
     * @param filtered records that are not road incidents of the Traffic Directorate
     */
    record ImportRun(
            long id,
            String status,
            @Nullable LocalDate from,
            @Nullable LocalDate to,
            @Nullable Instant startedAt,
            @Nullable Instant endedAt,
            long read,
            long written,
            long filtered,
            long skipped) {}
}
