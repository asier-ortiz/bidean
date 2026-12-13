package com.asierortiz.bidean.alerts;

import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

@Component
class JdbcAlertStatistics implements AlertStatistics {

    private final JdbcClient jdbc;

    JdbcAlertStatistics(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public long subscriptions() {
        return jdbc.sql("SELECT count(*) FROM push_subscription")
                .query(Long.class)
                .single();
    }

    @Override
    public long notificationsSince(Instant since) {
        return jdbc.sql("SELECT count(*) FROM push_delivery WHERE sent_at >= :since")
                .param("since", OffsetDateTime.ofInstant(since, ZoneOffset.UTC))
                .query(Long.class)
                .single();
    }
}
