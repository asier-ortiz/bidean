package com.asierortiz.bidean.history;

import com.asierortiz.bidean.shared.RoadCode;
import org.jspecify.annotations.Nullable;

/**
 * @param incidents incidents in the whole history
 * @param kmMin first kilometre point of the road in the kilometre index
 * @param kmMax last kilometre point in the index; from the index rather than the raw records, so that
 *     a single mistyped kilometre does not stretch the road
 */
public record RoadHistorySummary(
        RoadCode road,
        long incidents,
        @Nullable Double kmMin,
        @Nullable Double kmMax) {}
