package com.asierortiz.bidean.roads;

import com.asierortiz.bidean.shared.RoadCode;
import java.util.List;
import org.jspecify.annotations.Nullable;

/**
 * @param code canonical road code, e.g. {@code AP-68}
 * @param slug lower-case code used in page URLs, e.g. {@code ap-68}
 * @param kmFrom first kilometre known on the road, rounded down: the lowest of what was seen on it and of
 *     its kilometre points; null when nothing has one
 * @param kmTo last kilometre known on the road, rounded up
 * @param activeIncidents incidents in force right now
 * @param upcomingIncidents planned works and events announced but not started yet
 * @param cameras traffic cameras on the road
 * @param pastIncidents incidents in the history, since 2021
 * @param inHistory whether the Traffic Directorate's history records the road. False for the roads it
 *     leaves out (the AP-8, the GI-20, the BI-30…): the live feed has published several incidents on
 *     them since it has been watched, and the history none, or next to none, of those days. Their
 *     {@code pastIncidents} say nothing of how the road fares
 * @param towns the municipalities the road runs through, in the order of its kilometres, so the first
 *     and the last are its ends; empty when the history does not say where it runs
 */
record Road(
        String code,
        String slug,
        @Nullable Double kmFrom,
        @Nullable Double kmTo,
        int activeIncidents,
        int upcomingIncidents,
        int cameras,
        long pastIncidents,
        boolean inHistory,
        List<String> towns) {

    static Road of(
            RoadCode code,
            @Nullable Double kmMin,
            @Nullable Double kmMax,
            int active,
            int upcoming,
            int cameras,
            long past,
            boolean inHistory,
            List<String> towns) {
        return new Road(
                code.value(),
                code.slug(),
                kmMin == null ? null : Math.floor(kmMin),
                kmMax == null ? null : Math.ceil(kmMax),
                active,
                upcoming,
                cameras,
                past,
                inHistory,
                List.copyOf(towns));
    }
}
