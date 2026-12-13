package com.asierortiz.bidean.history;

import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.List;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Reads Spring Batch's own tables: they already record every import, its parameters and its counts. */
@Component
class JdbcHistoryAdministration implements HistoryAdministration {

    private static final Logger log = LoggerFactory.getLogger(JdbcHistoryAdministration.class);

    /** Batch stores times without a zone, in the server's. */
    private static final ZoneId BATCH_TIME = ZoneId.systemDefault();

    private final JdbcClient jdbc;
    private final HistoryImports imports;

    JdbcHistoryAdministration(JdbcClient jdbc, HistoryImports imports) {
        this.jdbc = jdbc;
        this.imports = imports;
    }

    @Override
    public List<ImportRun> recentImports(int limit) {
        return jdbc.sql("""
                        SELECT e.job_execution_id, e.status, e.start_time, e.end_time,
                               max(p.parameter_value) FILTER (WHERE p.parameter_name = 'from') AS from_day,
                               max(p.parameter_value) FILTER (WHERE p.parameter_name = 'to') AS to_day,
                               coalesce(sum(s.read_count), 0) AS read, coalesce(sum(s.write_count), 0) AS written,
                               coalesce(sum(s.filter_count), 0) AS filtered, coalesce(sum(s.process_skip_count), 0) AS skipped
                        FROM batch_job_execution e
                        JOIN batch_job_instance i ON i.job_instance_id = e.job_instance_id AND i.job_name = :job
                        LEFT JOIN batch_job_execution_params p ON p.job_execution_id = e.job_execution_id
                        LEFT JOIN batch_step_execution s ON s.job_execution_id = e.job_execution_id
                        GROUP BY e.job_execution_id, e.status, e.start_time, e.end_time
                        ORDER BY e.job_execution_id DESC
                        LIMIT :limit
                        """)
                .param("job", HistoryJobConfiguration.JOB)
                .param("limit", limit)
                .query((rs, row) -> new ImportRun(
                        rs.getLong("job_execution_id"),
                        rs.getString("status"),
                        day(rs.getString("from_day")),
                        day(rs.getString("to_day")),
                        instant(rs.getObject("start_time", LocalDateTime.class)),
                        instant(rs.getObject("end_time", LocalDateTime.class)),
                        rs.getLong("read"),
                        rs.getLong("written"),
                        rs.getLong("filtered"),
                        rs.getLong("skipped")))
                .list();
    }

    @Override
    public void importInBackground(LocalDate from, LocalDate to) {
        Thread.ofVirtual().name("history-import").start(() -> {
            try {
                imports.range(from, to);
            } catch (Exception e) {
                log.warn("History import {} to {} failed", from, to, e);
            }
        });
    }

    private static @Nullable LocalDate day(@Nullable String value) {
        return value == null ? null : LocalDate.parse(value);
    }

    private static @Nullable Instant instant(@Nullable LocalDateTime time) {
        return time == null ? null : time.atZone(BATCH_TIME).toInstant();
    }
}
