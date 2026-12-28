package com.asierortiz.bidean.roads;

import com.asierortiz.bidean.shared.RoadCode;
import java.util.Set;

/** The roads Bidean has a page for: those with an incident, live or past, or a camera. */
public interface KnownRoads {

    /** Their codes. */
    Set<RoadCode> codes();
}
