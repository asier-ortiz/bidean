package com.asierortiz.bidean.feeds.status;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Arrays;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** How fresh the data behind the pages is: the footer says "updated 2 min ago" from this. */
@RestController
@RequestMapping("/api/{version}/meta")
@Tag(name = "Meta")
class FreshnessController {

    private final FeedStatusRepository statuses;
    private final StaleLimits staleAfter;
    private final Clock clock;

    FreshnessController(FeedStatusRepository statuses, StaleLimits staleAfter, Clock clock) {
        this.statuses = statuses;
        this.staleAfter = staleAfter;
        this.clock = clock;
    }

    @GetMapping(path = "/freshness", version = "v1")
    @Operation(
            summary = "When each source was last read successfully",
            description = "And whether what it gave may be out of date: unread for too long, or read fine from a"
                    + " publisher that has stopped publishing.")
    List<FeedFreshness> freshness() {
        Map<FeedName, FeedStatus> byFeed =
                statuses.findAll().stream().collect(Collectors.toMap(FeedStatus::feed, Function.identity()));
        Instant now = clock.instant();
        return Arrays.stream(FeedName.values())
                .map(feed -> FeedFreshness.of(
                        feed, byFeed.get(feed), now, staleAfter.of(feed), staleAfter.silentAfter(feed)))
                .toList();
    }

    /**
     * @param lastSuccessAt last time the feed was read without errors
     * @param publishedAt the publisher's timestamp of that content, when it has one
     * @param stale true when what the feed gave may be out of date: it has not been read successfully
     *     for as long as its own {@linkplain StaleLimits limit}, or ever, or it is silent
     * @param silent true when the feed is read fine but its publisher has published nothing new for
     *     longer than it ever goes quiet (DATEX only)
     */
    record FeedFreshness(
            FeedName feed,
            @Nullable Instant lastSuccessAt,
            @Nullable Instant publishedAt,
            @Nullable Instant lastFailureAt,
            int consecutiveFailures,
            boolean stale,
            boolean silent) {

        static FeedFreshness of(
                FeedName feed,
                @Nullable FeedStatus status,
                Instant now,
                Duration staleAfter,
                @Nullable Duration silentAfter) {
            if (status == null) {
                return new FeedFreshness(feed, null, null, null, 0, true, false);
            }
            Instant lastSuccess = status.lastSuccessAt();
            Instant published = status.publishedAt();
            boolean unread = lastSuccess == null || lastSuccess.isBefore(now.minus(staleAfter));
            // Unread, it may be the reading that fails: the publisher's silence is told only of a
            // feed that answers.
            boolean silent =
                    !unread && published != null && silentAfter != null && published.isBefore(now.minus(silentAfter));
            return new FeedFreshness(
                    feed,
                    lastSuccess,
                    published,
                    status.lastFailureAt(),
                    status.consecutiveFailures(),
                    unread || silent,
                    silent);
        }
    }
}
