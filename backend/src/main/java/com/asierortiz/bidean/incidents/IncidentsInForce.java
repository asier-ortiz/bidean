package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.shared.RoadCode;
import java.util.List;
import java.util.Set;

/**
 * What is in force on the roads right now, for whoever has to tell of it at a moment of their own and
 * not when it began: the alerts, whose hours open while an accident of half an hour ago is still there.
 */
public interface IncidentsInForce {

    /**
     * Every incident in force on any of some roads, each as its opening was told, with what it says
     * now: an accident that has come to close the road says so. Works and events announced ahead are
     * left out until they begin.
     */
    List<IncidentOpened> on(Set<RoadCode> roads);
}
