package com.asierortiz.bidean;

import io.swagger.v3.oas.models.OpenAPI;
import io.swagger.v3.oas.models.info.Info;
import io.swagger.v3.oas.models.info.License;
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

    @Bean
    OpenAPI bideanOpenApi() {
        return new OpenAPI()
                .info(new Info()
                        .title("Bidean API")
                        .version("1")
                        .description("Live and historical road traffic for the Basque Country, from official data.")
                        .license(new License().name("MIT").url("https://opensource.org/license/mit")));
    }

    /** Polling the feeds is switched off in tests, which drive ingestion themselves. */
    @Configuration(proxyBeanMethods = false)
    @EnableScheduling
    @ConditionalOnBooleanProperty(name = "bidean.scheduling.enabled", matchIfMissing = true)
    static class SchedulingConfiguration {}
}
