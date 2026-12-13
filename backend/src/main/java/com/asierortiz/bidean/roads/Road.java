package com.asierortiz.bidean.roads;

import com.asierortiz.bidean.shared.RoadCode;
import org.jspecify.annotations.Nullable;

/**
 * @param code canonical road code, e.g. {@code AP-68}
 * @param slug lower-case code used in page URLs, e.g. {@code ap-68}
 * @param kmFrom first kilometre known on the road, rounded down; null when nothing seen on it has one
 * @param kmTo last kilometre known on the road, rounded up
 * @param activeIncidents incidents in force right now
 * @param upcomingIncidents planned works and events announced but not started yet
 * @param cameras traffic cameras on the road
 * @param pastIncidents incidents in the history, since 2021
 */
record Road(
        String code,
        String slug,
        @Nullable Double kmFrom,
        @Nullable Double kmTo,
        int activeIncidents,
        int upcomingIncidents,
        int cameras,
        long pastIncidents) {

    static Road of(
            RoadCode code,
            @Nullable Double kmMin,
            @Nullable Double kmMax,
            int active,
            int upcoming,
            int cameras,
            long past) {
        return new Road(
                code.value(),
                code.slug(),
                kmMin == null ? null : Math.floor(kmMin),
                kmMax == null ? null : Math.ceil(kmMax),
                active,
                upcoming,
                cameras,
                past);
    }
}
