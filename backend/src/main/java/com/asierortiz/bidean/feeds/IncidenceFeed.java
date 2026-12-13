package com.asierortiz.bidean.feeds;

import java.time.LocalDate;

/** The incident history published by Open Data Euskadi, one day at a time. */
public interface IncidenceFeed {

    /**
     * One page of the incidents active on a day, from every publisher.
     *
     * @param page from 1
     * @throws FeedUnavailableException when the page cannot be read, after retries
     */
    FeedIncidencePage page(LocalDate day, int page);
}
