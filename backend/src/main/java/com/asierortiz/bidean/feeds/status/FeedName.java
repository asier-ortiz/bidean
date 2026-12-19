package com.asierortiz.bidean.feeds.status;

/** The external feeds Bidean reads. */
public enum FeedName {

    /** Live situations, DATEX II feed of the Basque Traffic Directorate. */
    DATEX_SITUATIONS,

    /** Camera list, Open Data Euskadi. */
    EUSKADI_CAMERAS,

    /** Incident history by day, Open Data Euskadi. */
    EUSKADI_INCIDENCES,

    /** Weather warnings by zone, Euskalmet; read only once a key to its API has been given. */
    EUSKALMET_WARNINGS,

    /** The course of each road, OpenStreetMap; imported once a month. */
    OSM_ROADS,

    /** The municipalities and their limits, OpenStreetMap; imported once a month. */
    OSM_TOWNS
}
