package com.asierortiz.bidean.feeds;

import java.time.LocalDate;
import java.util.List;

/** The official weather warnings of the Basque Country, zone by zone, as Euskalmet issues them. */
public interface WeatherWarningFeed {

    /**
     * False while no key to the service has been given: then nothing is read, and nothing is said of
     * the weather.
     */
    boolean configured();

    /**
     * What was issued on a day, for that day and the two after it: an answer for each zone and day,
     * also when it warns of nothing. Empty for a zone before its day's issue.
     *
     * @throws FeedUnavailableException when the service cannot be read
     */
    List<FeedWarningForecast> issuedOn(LocalDate day);
}
