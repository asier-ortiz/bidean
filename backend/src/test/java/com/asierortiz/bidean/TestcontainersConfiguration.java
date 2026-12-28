package com.asierortiz.bidean;

import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.context.annotation.Bean;
import org.testcontainers.postgresql.PostgreSQLContainer;
import org.testcontainers.utility.DockerImageName;

/**
 * A real PostGIS database for integration tests: the image of {@code backend/compose.yaml}, which a
 * Mac needs, unless {@code BIDEAN_POSTGIS_IMAGE} names another. The tests on GitHub name the one a
 * server runs, which is built for their machines and not for a Mac.
 */
@TestConfiguration(proxyBeanMethods = false)
public class TestcontainersConfiguration {

    static final DockerImageName POSTGIS = DockerImageName.parse(image()).asCompatibleSubstituteFor("postgres");

    @Bean
    @ServiceConnection
    PostgreSQLContainer postgisContainer() {
        return new PostgreSQLContainer(POSTGIS);
    }

    private static String image() {
        String named = System.getenv("BIDEAN_POSTGIS_IMAGE");
        return named == null || named.isBlank() ? "imresamu/postgis:18-3.6-alpine" : named;
    }
}
