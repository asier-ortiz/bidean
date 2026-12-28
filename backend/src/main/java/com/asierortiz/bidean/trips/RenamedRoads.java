package com.asierortiz.bidean.trips;

import com.asierortiz.bidean.history.KilometreLocation;
import com.asierortiz.bidean.shared.RoadCode;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeMap;

/**
 * The codes the map gives roads that Bidean has no page under, each with the road it is here: the
 * one with a page whose kilometre posts stand where that code's own do, number for number.
 *
 * <p>A road is given a new code, and whoever publishes about it follows in their own time. The
 * Provincial Council of Bizkaia renumbered stretches of its roads and the feeds went on under the
 * old numbers: on the map, the BI-2235 from Gernika-Lumo towards Bermeo is the BI-3215, and the
 * N-634 through Muskiz the BI-3724. The posts did not move. Nine such codes were found on the real
 * kilometre points on 28 Dec 2026, and a tenth that showed the way: the autovía between Beasain and
 * Bergara, the feeds' A-636 and the map's AP-636, 3.6 % of all the map drove between the 59 largest
 * places. That one is told apart by name as well, like any road with two ({@code RoadNames}); the
 * rest are known by their posts alone, and so will be the next road to be renumbered.
 */
final class RenamedRoads {

    /**
     * Two posts of the same number are one when they stand this near: a post learnt from the history
     * is the middle of where incidents were published at that kilometre, and not the post itself.
     */
    static final double SAME_POST_WITHIN_METRES = 100;

    /** One post in common is a junction two roads count from; two are one road. */
    static final int POSTS_IN_COMMON = 2;

    private static final double METRES_PER_DEGREE = 111_195;

    private RenamedRoads() {}

    /**
     * @param known the roads Bidean has a page for
     * @param points every kilometre point known, under whatever code it is filed
     * @return for each code with kilometre points and no page, the road with a page that shares the
     *     most of its posts; a code that shares fewer than two with any is left out
     */
    static Map<RoadCode, RoadCode> of(Set<RoadCode> known, List<KilometreLocation> points) {
        Map<Integer, List<KilometreLocation>> withAPage = new HashMap<>();
        Map<RoadCode, List<KilometreLocation>> without = new TreeMap<>();
        for (KilometreLocation point : points) {
            if (known.contains(point.road())) {
                withAPage.computeIfAbsent(point.km(), km -> new ArrayList<>()).add(point);
            } else {
                without.computeIfAbsent(point.road(), road -> new ArrayList<>()).add(point);
            }
        }
        Map<RoadCode, RoadCode> renamed = new HashMap<>();
        without.forEach((code, posts) -> {
            // In the roads' own order, so that of two that share as many the same one is always chosen.
            Map<RoadCode, Integer> inCommon = new TreeMap<>();
            for (KilometreLocation post : posts) {
                for (KilometreLocation other : withAPage.getOrDefault(post.km(), List.of())) {
                    if (metres(post, other) <= SAME_POST_WITHIN_METRES) {
                        inCommon.merge(other.road(), 1, Integer::sum);
                    }
                }
            }
            inCommon.entrySet().stream()
                    .filter(road -> road.getValue() >= POSTS_IN_COMMON)
                    .max(Map.Entry.comparingByValue())
                    .ifPresent(road -> renamed.put(code, road.getKey()));
        });
        return Map.copyOf(renamed);
    }

    private static double metres(KilometreLocation a, KilometreLocation b) {
        double x = (a.longitude() - b.longitude()) * Math.cos(Math.toRadians((a.latitude() + b.latitude()) / 2));
        double y = a.latitude() - b.latitude();
        return Math.sqrt(x * x + y * y) * METRES_PER_DEGREE;
    }
}
