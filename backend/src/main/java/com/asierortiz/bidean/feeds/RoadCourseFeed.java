package com.asierortiz.bidean.feeds;

import java.util.List;

/** The course of the Basque Country's roads, as OpenStreetMap maps them. */
public interface RoadCourseFeed {

    /**
     * Every stretch of road that carries a road code, once for each road it carries (a carriageway
     * shared by two roads counts for both). Slip roads are left out: they carry no road's code.
     *
     * @throws FeedUnavailableException when OpenStreetMap cannot be read
     */
    List<FeedRoadWay> ways();
}
