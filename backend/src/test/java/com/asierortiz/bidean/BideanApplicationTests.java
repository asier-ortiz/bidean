package com.asierortiz.bidean;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;

@SpringBootTest
@Import(TestcontainersConfiguration.class)
class BideanApplicationTests {

    @Autowired
    JdbcClient jdbc;

    @Test
    void migrationsEnablePostgis() {
        String version =
                jdbc.sql("SELECT postgis_lib_version()").query(String.class).single();

        assertThat(version).startsWith("3.");
    }
}
