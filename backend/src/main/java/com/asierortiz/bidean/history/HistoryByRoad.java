package com.asierortiz.bidean.history;

import java.util.List;

/** History figures per road, for the road catalogue. */
public interface HistoryByRoad {

    /** One entry for every road with incidents in the history. */
    List<RoadHistorySummary> summarize();
}
