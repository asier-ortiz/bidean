package com.asierortiz.bidean.feeds;

import java.time.Duration;

/** The live DATEX II publication: every situation active on Basque roads right now. */
public interface DatexFeed {

    /**
     * Longer than the publisher ever goes without a new publication: it publishes every ten minutes, by
     * day and by night. A feed that still answers with a publication older than this has stopped being
     * fed, as it did from 13:48 on 21 Dec 2026, the day the DGT, which serves it, was hit by a
     * cyberattack: what it says may have changed on the roads since.
     */
    Duration SILENT_AFTER = Duration.ofHours(1);

    /**
     * Downloads and parses the current publication, retrying transient failures.
     *
     * @throws FeedUnavailableException when the feed cannot be read or parsed
     */
    DatexSnapshot fetch();
}
