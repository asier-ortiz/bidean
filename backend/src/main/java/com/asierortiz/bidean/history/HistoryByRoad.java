package com.asierortiz.bidean.history;

import com.asierortiz.bidean.shared.RoadCode;
import java.time.Instant;
import java.util.List;
import java.util.Map;

/** History figures per road, for the road catalogue. */
public interface HistoryByRoad {

    /** One entry for every road with incidents in the history. */
    List<RoadHistorySummary> summarize();

    /** How many incidents of each road the history holds that began at or after a moment. */
    Map<RoadCode, Long> startedSince(Instant since);
}
