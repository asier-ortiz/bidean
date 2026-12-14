package com.asierortiz.bidean.history;

import java.util.List;

/** The municipalities of the history and where they lie, to place the destinations the live feed names. */
public interface Towns {

    /** Every municipality with at least two incidents with a position, by name. */
    List<TownLocation> locations();
}
