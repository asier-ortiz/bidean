package com.asierortiz.bidean.feeds.status;

import java.time.Clock;
import java.time.Instant;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Records every read of a feed. Each record commits on its own, so a failure is remembered even when
 * the caller's work rolls back.
 */
@Component
public class FeedStatusRecorder {

    private final FeedStatusRepository statuses;
    private final TransactionTemplate newTransaction;
    private final Clock clock;

    FeedStatusRecorder(FeedStatusRepository statuses, PlatformTransactionManager transactions, Clock clock) {
        this.statuses = statuses;
        this.newTransaction = new TransactionTemplate(transactions);
        this.newTransaction.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.clock = clock;
    }

    public void succeeded(FeedName feed, @Nullable Instant publishedAt) {
        update(feed, status -> status.succeeded(clock.instant(), publishedAt));
    }

    public void failed(FeedName feed, Throwable error) {
        failed(feed, describe(error));
    }

    /** A read that ended without an error and still gave nothing to keep. */
    public void failed(FeedName feed, String why) {
        update(feed, status -> status.failed(clock.instant(), why));
    }

    private void update(FeedName feed, java.util.function.Consumer<FeedStatus> change) {
        newTransaction.executeWithoutResult(tx -> {
            FeedStatus status = statuses.findById(feed).orElseGet(() -> new FeedStatus(feed));
            change.accept(status);
            statuses.save(status);
        });
    }

    private static String describe(Throwable error) {
        Throwable root = error;
        while (root.getCause() != null && root.getCause() != root) {
            root = root.getCause();
        }
        return root == error
                ? error.getClass().getSimpleName() + ": " + error.getMessage()
                : error.getMessage() + " (" + root.getClass().getSimpleName() + ": " + root.getMessage() + ")";
    }
}
