package com.asierortiz.bidean.history;

import java.time.Clock;
import java.time.LocalDate;
import java.time.ZoneId;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.batch.core.BatchStatus;
import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.JobExecution;
import org.springframework.batch.core.job.parameters.JobParameters;
import org.springframework.batch.core.job.parameters.JobParametersBuilder;
import org.springframework.batch.core.launch.JobInstanceAlreadyCompleteException;
import org.springframework.batch.core.launch.JobOperator;
import org.springframework.batch.core.repository.JobRepository;
import org.springframework.stereotype.Service;

/** Starts imports: the backfill of everything since a day, and the regular import of the last two days. */
@Service
class HistoryImports {

    private static final Logger log = LoggerFactory.getLogger(HistoryImports.class);
    static final ZoneId BASQUE_TIME = ZoneId.of("Europe/Madrid");

    private final JobOperator jobs;
    private final JobRepository repository;
    private final Job historyImport;
    private final Clock clock;

    HistoryImports(JobOperator jobs, JobRepository repository, Job historyImport, Clock clock) {
        this.jobs = jobs;
        this.repository = repository;
        this.historyImport = historyImport;
        this.clock = clock;
    }

    /**
     * An import cut short by a shutdown or a crash is still recorded as running, and Batch refuses to
     * start a running job again. Only one instance of the application runs imports, so at startup any
     * "running" import is such a leftover: it is marked as failed, which lets it resume.
     */
    void recoverInterrupted() {
        for (JobExecution execution : repository.findRunningJobExecutions(HistoryJobConfiguration.JOB)) {
            log.warn("Recovering history import {} interrupted at {}", execution.getId(), execution.getLastUpdated());
            jobs.recover(execution);
        }
    }

    /**
     * Imports from {@code from} to yesterday. The job instance is identified by {@code from} alone, so a
     * backfill that failed halfway resumes where it stopped, and one that completed is not run again.
     */
    BatchStatus backfill(LocalDate from) throws Exception {
        return backfillUntil(from, today().minusDays(1));
    }

    BatchStatus backfillUntil(LocalDate from, LocalDate to) throws Exception {
        JobParameters parameters = new JobParametersBuilder()
                .addLocalDate("from", from)
                .addLocalDate("to", to, false)
                .toJobParameters();
        try {
            return run(parameters);
        } catch (JobInstanceAlreadyCompleteException e) {
            log.info("History backfill from {} already done", from);
            return BatchStatus.COMPLETED;
        }
    }

    /** Imports yesterday and today again: incidents appear and are edited all day. */
    BatchStatus recent() throws Exception {
        LocalDate today = today();
        return run(new JobParametersBuilder()
                .addLocalDate("from", today.minusDays(1))
                .addLocalDate("to", today)
                .addLong("requestedAt", clock.millis())
                .toJobParameters());
    }

    /** Imports a range of days as a new job instance. */
    BatchStatus range(LocalDate from, LocalDate to) throws Exception {
        return run(new JobParametersBuilder()
                .addLocalDate("from", from)
                .addLocalDate("to", to)
                .addLong("requestedAt", clock.millis())
                .toJobParameters());
    }

    private BatchStatus run(JobParameters parameters) throws Exception {
        JobExecution execution = jobs.start(historyImport, parameters);
        log.info(
                "History import {} to {}: {}",
                parameters.getLocalDate("from"),
                parameters.getLocalDate("to"),
                execution.getStatus());
        return execution.getStatus();
    }

    private LocalDate today() {
        return LocalDate.ofInstant(clock.instant(), BASQUE_TIME);
    }
}
