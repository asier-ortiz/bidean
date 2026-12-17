package com.asierortiz.bidean.history;

import com.asierortiz.bidean.shared.RoadCode;
import java.util.List;
import org.jspecify.annotations.Nullable;

/**
 * @param incidents incidents in the whole history
 * @param kmMin first kilometre point of the road in the kilometre index
 * @param kmMax last kilometre point in the index; from the index rather than the raw records, so that
 *     a single mistyped kilometre does not stretch the road
 * @param towns the municipalities the road runs through, in the order of its kilometres: the first and
 *     the last are its ends, as far as the history knows. Empty when no incident on it says where it was
 * @param firstTownKm the kilometre the first of those towns' incidents lie around; null without towns
 * @param lastTownKm the same for the last town: the road may go on well beyond either
 */
public record RoadHistorySummary(
        RoadCode road,
        long incidents,
        @Nullable Double kmMin,
        @Nullable Double kmMax,
        List<String> towns,
        @Nullable Double firstTownKm,
        @Nullable Double lastTownKm) {

    public RoadHistorySummary {
        towns = List.copyOf(towns);
    }
}
