package com.asierortiz.bidean.admin;

import com.asierortiz.bidean.alerts.AlertStatistics;
import com.asierortiz.bidean.feeds.FeedHealth;
import com.asierortiz.bidean.history.HistoryAdministration;
import com.asierortiz.bidean.history.HistoryAdministration.ImportRun;
import com.asierortiz.bidean.live.LiveStreams;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotNull;
import java.security.Principal;
import java.time.Clock;
import java.time.Duration;
import java.time.LocalDate;
import java.util.List;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.modulith.events.IncompleteEventPublications;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

/** Requires the ADMIN role; see SecurityConfiguration. */
@RestController
@RequestMapping("/api/{version}/admin")
@Tag(name = "Admin", description = "Operations, behind a login")
class AdminController {

    /** An import of more than this would hold the API for hours; the backfill is for that. */
    static final int MAX_IMPORT_DAYS = 400;

    private final FeedHealth feeds;
    private final HistoryAdministration history;
    private final LiveStreams live;
    private final AlertStatistics alerts;
    private final IncompleteEventPublications events;
    private final JdbcClient jdbc;
    private final Clock clock;
    private final String version;

    AdminController(
            FeedHealth feeds,
            HistoryAdministration history,
            LiveStreams live,
            AlertStatistics alerts,
            IncompleteEventPublications events,
            JdbcClient jdbc,
            Clock clock,
            @Value("${bidean.version}") String version) {
        this.version = version;
        this.feeds = feeds;
        this.history = history;
        this.live = live;
        this.alerts = alerts;
        this.events = events;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @GetMapping(path = "/me", version = "v1")
    @Operation(summary = "Who is logged in")
    Me me(Principal principal) {
        return new Me(principal.getName());
    }

    @GetMapping(path = "/status", version = "v1")
    @Operation(summary = "How Bidean is doing")
    Status status() {
        return new Status(
                version,
                feeds.all(),
                history.recentImports(10),
                live.open(),
                alerts.subscriptions(),
                alerts.notificationsSince(clock.instant().minus(Duration.ofDays(1))),
                // Delivered events are deleted (spring.modulith.events.completion-mode); what remains waits.
                jdbc.sql("SELECT count(*) FROM event_publication")
                        .query(Long.class)
                        .single());
    }

    @PostMapping(path = "/history/imports", version = "v1")
    @ResponseStatus(HttpStatus.ACCEPTED)
    @Operation(summary = "Import a range of days again, in the background")
    void importDays(@Valid @RequestBody ImportRequest request) {
        if (request.from().isAfter(request.to())
                || request.from().plusDays(MAX_IMPORT_DAYS).isBefore(request.to())) {
            ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                    HttpStatus.BAD_REQUEST, "A range from one day to " + MAX_IMPORT_DAYS + " days");
            problem.setTitle("Invalid range");
            throw new ErrorResponseException(HttpStatus.BAD_REQUEST, problem, null);
        }
        history.importInBackground(request.from(), request.to());
    }

    @PostMapping(path = "/events/resubmit", version = "v1")
    @ResponseStatus(HttpStatus.ACCEPTED)
    @Operation(summary = "Deliver again the module events that are still waiting for a listener")
    void resubmitEvents() {
        events.resubmitIncompletePublicationsOlderThan(Duration.ofMinutes(1));
    }

    record Me(String username) {}

    /**
     * @param version the release that is running, as its image was built; "dev" outside an image
     * @param liveStreams pages connected to the live stream right now
     * @param notificationsLastDay Web Push notifications sent in the last 24 hours
     * @param pendingEvents module events not yet delivered to every listener
     */
    record Status(
            String version,
            List<FeedHealth.State> feeds,
            List<ImportRun> imports,
            int liveStreams,
            long pushSubscriptions,
            long notificationsLastDay,
            long pendingEvents) {}

    record ImportRequest(@NotNull LocalDate from, @NotNull LocalDate to) {}
}
