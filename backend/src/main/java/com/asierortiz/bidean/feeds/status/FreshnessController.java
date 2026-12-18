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
    @Operation(summary = "When each source was last read successfully")
    List<FeedFreshness> freshness() {
        Map<FeedName, FeedStatus> byFeed =
                statuses.findAll().stream().collect(Collectors.toMap(FeedStatus::feed, Function.identity()));
        Instant now = clock.instant();
        return Arrays.stream(FeedName.values())
                .map(feed -> FeedFreshness.of(feed, byFeed.get(feed), now, staleAfter.of(feed)))
                .toList();
    }

    /**
     * @param lastSuccessAt last time the feed was read without errors
     * @param publishedAt the publisher's timestamp of that content, when it has one
     * @param stale true when the feed has not been read successfully for as long as its own
     *     {@linkplain StaleLimits limit}, or ever
     */
    record FeedFreshness(
            FeedName feed,
            @Nullable Instant lastSuccessAt,
            @Nullable Instant publishedAt,
            @Nullable Instant lastFailureAt,
            int consecutiveFailures,
            boolean stale) {

        static FeedFreshness of(FeedName feed, @Nullable FeedStatus status, Instant now, Duration staleAfter) {
            if (status == null) {
                return new FeedFreshness(feed, null, null, null, 0, true);
            }
            Instant lastSuccess = status.lastSuccessAt();
            boolean stale = lastSuccess == null || lastSuccess.isBefore(now.minus(staleAfter));
            return new FeedFreshness(
                    feed,
                    lastSuccess,
                    status.publishedAt(),
                    status.lastFailureAt(),
                    status.consecutiveFailures(),
                    stale);
        }
    }
}
