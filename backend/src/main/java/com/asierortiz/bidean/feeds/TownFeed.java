package com.asierortiz.bidean.feeds;

import java.util.List;

/** The municipalities of the Basque Country and their limits, as OpenStreetMap maps them. */
public interface TownFeed {

    /**
     * Every municipality of Araba, Bizkaia and Gipuzkoa. The common lands no municipality holds (the
     * parzonerías) are left out: nobody looks for the traffic there.
     *
     * @throws FeedUnavailableException when OpenStreetMap cannot be read
     */
    List<FeedTown> towns();
}
