package com.asierortiz.bidean.history;

import com.asierortiz.bidean.feeds.FeedIncidence;
import com.asierortiz.bidean.feeds.IncidenceFeed;
import java.time.Clock;
import java.time.LocalDate;
import org.springframework.batch.core.configuration.annotation.StepScope;
import org.springframework.batch.core.job.Job;
import org.springframework.batch.core.job.JobExecution;
import org.springframework.batch.core.job.builder.JobBuilder;
import org.springframework.batch.core.listener.JobExecutionListener;
import org.springframework.batch.core.repository.JobRepository;
import org.springframework.batch.core.step.Step;
import org.springframework.batch.core.step.builder.StepBuilder;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.transaction.PlatformTransactionManager;

/**
 * The import job: read the days of a range page by page, keep the Traffic Directorate's road incidents,
 * upsert them, and rebuild the kilometre index and the town locations when done. Its parameters are
 * {@code from} and {@code to}.
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(HistoryProperties.class)
class HistoryJobConfiguration {

    static final String JOB = "historyImport";

    /** More unreadable records than this in one import means something is wrong with the source itself. */
    static final int SKIP_LIMIT = 1_000;

    @Bean
    Job historyImport(JobRepository jobs, Step importDays, JdbcKilometreIndex kilometreIndex, JdbcTowns towns) {
        return new JobBuilder(JOB, jobs)
                .start(importDays)
                .listener(new JobExecutionListener() {
                    @Override
                    public void afterJob(JobExecution execution) {
                        kilometreIndex.rebuild();
                        kilometreIndex.load();
                        towns.load();
                    }
                })
                .build();
    }

    @Bean
    Step importDays(
            JobRepository jobs,
            PlatformTransactionManager transactions,
            DayPageReader reader,
            JdbcClient jdbc,
            Clock clock,
            HistoryProperties properties) {
        return new StepBuilder("importDays", jobs)
                .<FeedIncidence, FeedIncidence>chunk(properties.chunkSize())
                .transactionManager(transactions)
                .reader(reader)
                .processor(new HistoricalIncidentFilter())
                .writer(new HistoricalIncidentWriter(jdbc, clock))
                .faultTolerant()
                .skip(UnusableRecordException.class)
                .skipLimit(SKIP_LIMIT)
                .build();
    }

    @Bean
    @StepScope
    DayPageReader dayPageReader(
            IncidenceFeed feed,
            HistoryProperties properties,
            @Value("#{jobParameters['from']}") LocalDate from,
            @Value("#{jobParameters['to']}") LocalDate to) {
        return new DayPageReader(feed, from, to, properties.requestDelay());
    }
}
