package com.asierortiz.bidean.history;

import com.asierortiz.bidean.feeds.FeedIncidence;
import org.jspecify.annotations.Nullable;
import org.springframework.batch.infrastructure.item.ItemProcessor;

/**
 * Keeps the road incidents of the Basque Traffic Directorate (source 1). City publishers' street works
 * and the twice-daily bulletins of mountain passes and winter sections are filtered out: they are
 * not incidents, and the bulletins alone would be most of the history.
 */
class HistoricalIncidentFilter implements ItemProcessor<FeedIncidence, FeedIncidence> {

    static final String TRAFFIC_DIRECTORATE = "1";

    @Override
    public @Nullable FeedIncidence process(FeedIncidence incidence) {
        if (!TRAFFIC_DIRECTORATE.equals(incidence.sourceId()) || incidence.bulletin()) {
            return null;
        }
        if (incidence.startedAt() == null) {
            throw new UnusableRecordException("Incidence " + incidence.id() + " has no readable start date");
        }
        return incidence;
    }
}
