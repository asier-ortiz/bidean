package com.asierortiz.bidean.feeds;

import java.util.List;

/** The course of the Basque Country's roads, and the places along them, as OpenStreetMap maps them. */
public interface RoadCourseFeed {

    /**
     * Every stretch of road that carries a road code, once for each road it carries (a carriageway
     * shared by two roads counts for both). Slip roads are left out: they carry no road's code.
     *
     * @throws FeedUnavailableException when OpenStreetMap cannot be read
     */
    List<FeedRoadWay> ways();

    /**
     * Every city, town, village and hamlet, and every district of one, by the name it goes by, written
     * as the feeds write bilingual names ({@code Arrasate/Mondragón}), with what else it is called.
     *
     * @throws FeedUnavailableException when OpenStreetMap cannot be read
     */
    List<FeedPlace> places();
}
