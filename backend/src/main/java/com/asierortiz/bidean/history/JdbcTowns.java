package com.asierortiz.bidean.history;

import java.util.List;
import java.util.concurrent.atomic.AtomicReference;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/** Reads where each municipality lies from the history, at startup and after every import, and keeps it in memory. */
@Component
class JdbcTowns implements Towns {

    private static final Logger log = LoggerFactory.getLogger(JdbcTowns.class);

    private static final String LOCATIONS = """
            SELECT municipality,
                   percentile_cont(0.5) WITHIN GROUP (ORDER BY ST_X(location)) AS lon,
                   percentile_cont(0.5) WITHIN GROUP (ORDER BY ST_Y(location)) AS lat
            FROM historical_incident
            WHERE municipality IS NOT NULL AND municipality <> '' AND location IS NOT NULL
            GROUP BY municipality
            HAVING count(*) >= 2
            ORDER BY municipality
            """;

    private final JdbcClient jdbc;
    private final AtomicReference<List<TownLocation>> towns = new AtomicReference<>(List.of());

    JdbcTowns(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @EventListener(ApplicationReadyEvent.class)
    void load() {
        List<TownLocation> found = jdbc.sql(LOCATIONS)
                .query((rs, row) ->
                        new TownLocation(rs.getString("municipality"), rs.getDouble("lon"), rs.getDouble("lat")))
                .list();
        towns.set(List.copyOf(found));
        log.info("Town locations loaded: {} municipalities", found.size());
    }

    @Override
    public List<TownLocation> locations() {
        return towns.get();
    }
}
