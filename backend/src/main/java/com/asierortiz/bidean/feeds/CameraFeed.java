package com.asierortiz.bidean.feeds;

import java.util.List;

/** The traffic cameras published by Open Data Euskadi. */
public interface CameraFeed {

    /**
     * Downloads every page of the camera list.
     *
     * @throws FeedUnavailableException when any page cannot be read
     */
    List<FeedCamera> fetchAll();
}
