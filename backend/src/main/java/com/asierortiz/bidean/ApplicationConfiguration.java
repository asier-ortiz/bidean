package com.asierortiz.bidean;

import java.time.Clock;
import org.springframework.boot.autoconfigure.condition.ConditionalOnBooleanProperty;
import org.springframework.cache.annotation.EnableCaching;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.resilience.annotation.EnableResilientMethods;
import org.springframework.scheduling.annotation.EnableScheduling;

/** Cross-cutting infrastructure shared by every module. */
@Configuration(proxyBeanMethods = false)
@EnableResilientMethods
@EnableCaching
class ApplicationConfiguration {

    /** Every "now" goes through this clock, so tests can fix time. */
    @Bean
    Clock clock() {
        return Clock.systemUTC();
    }

    /** Polling the feeds is switched off in tests, which drive ingestion themselves. */
    @Configuration(proxyBeanMethods = false)
    @EnableScheduling
    @ConditionalOnBooleanProperty(name = "bidean.scheduling.enabled", matchIfMissing = true)
    static class SchedulingConfiguration {}
}
