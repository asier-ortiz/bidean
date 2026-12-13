package com.asierortiz.bidean.feeds;

/** The live DATEX II publication: every situation active on Basque roads right now. */
public interface DatexFeed {

    /**
     * Downloads and parses the current publication, retrying transient failures.
     *
     * @throws FeedUnavailableException when the feed cannot be read or parsed
     */
    DatexSnapshot fetch();
}
