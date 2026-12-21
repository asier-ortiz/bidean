package com.asierortiz.bidean.admin;

import com.asierortiz.bidean.feeds.FeedHealth;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Clock;
import java.time.Duration;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * One answer for a monitor outside the server, which can only tell a status from another: 200 while
 * all that feeds the pages is up to date, 503 once something has stopped without a noise. The admin
 * area and the dashboard show the same and more, to whoever goes and looks; this is for being told.
 * It needs no login, and says nothing the freshness endpoint does not already say in the open.
 */
@RestController
@RequestMapping("/api/{version}/meta")
@Tag(name = "Meta")
class HealthController {

    /**
     * Events are delivered again every five minutes ({@link EventResubmission}): one that has waited
     * this long has failed twice over, and is no passing hiccup.
     */
    static final Duration STUCK = Duration.ofMinutes(10);

    private final FeedHealth feeds;
    private final JdbcClient jdbc;
    private final Clock clock;

    HealthController(FeedHealth feeds, JdbcClient jdbc, Clock clock) {
        this.feeds = feeds;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @GetMapping(path = "/health", version = "v1")
    @Operation(
            summary = "Whether all that feeds the pages is up to date",
            description = "For an uptime monitor: 200 while every feed has been read within its own limit, the live"
                    + " feed's publisher is still publishing and no module event is stuck, 503 otherwise, with what"
                    + " is wrong in the body either way.")
    @ApiResponse(responseCode = "200", description = "Everything is up to date")
    @ApiResponse(
            responseCode = "503",
            description = "A feed is stale or its publisher silent, or events have waited over ten minutes")
    ResponseEntity<Health> health() {
        List<String> problems = new ArrayList<>();
        for (FeedHealth.State feed : feeds.overdue()) {
            if (feed.lastSuccessAt() == null) {
                problems.add(feed.feed() + " has never been read");
            } else if (feed.silent()) {
                problems.add(feed.feed() + " has published nothing new since " + feed.publishedAt());
            } else {
                problems.add(feed.feed() + " was last read at " + feed.lastSuccessAt());
            }
        }
        long stuck = jdbc.sql("SELECT count(*) FROM event_publication"
                        + " WHERE completion_date IS NULL AND publication_date < :before")
                .param("before", OffsetDateTime.ofInstant(clock.instant().minus(STUCK), ZoneOffset.UTC))
                .query(Long.class)
                .single();
        if (stuck > 0) {
            problems.add(stuck + " module events have waited over ten minutes for their listener");
        }
        return ResponseEntity.status(problems.isEmpty() ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE)
                .cacheControl(CacheControl.noStore())
                .body(new Health(problems.isEmpty(), problems));
    }

    /** @param problems what is wrong, in words; empty when nothing is */
    record Health(boolean ok, List<String> problems) {}
}
