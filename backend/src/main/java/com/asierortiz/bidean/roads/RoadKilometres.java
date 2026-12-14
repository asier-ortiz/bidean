package com.asierortiz.bidean.roads;

import com.asierortiz.bidean.history.KilometreLocation;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Where the known kilometre points of one road lie: enough for a browser to tell which roads are near
 * a place, and at which kilometre, without sending the place anywhere.
 *
 * @param road canonical road code, e.g. {@code AP-68}
 * @param points in kilometre order; kilometres with too few incidents to place them are missing
 */
record RoadKilometres(String road, List<KilometrePosition> points) {

    /**
     * @param lon WGS 84, to five decimals (about a metre): the median of many reports is no more exact
     * @param lat WGS 84, to five decimals
     */
    record KilometrePosition(int km, double lon, double lat) {}

    /** Groups points that come road by road, keeping their order. */
    static List<RoadKilometres> group(List<KilometreLocation> points) {
        Map<String, List<KilometrePosition>> byRoad = new LinkedHashMap<>();
        for (KilometreLocation point : points) {
            byRoad.computeIfAbsent(point.road().value(), any -> new ArrayList<>())
                    .add(new KilometrePosition(point.km(), round(point.longitude()), round(point.latitude())));
        }
        return byRoad.entrySet().stream()
                .map(road -> new RoadKilometres(road.getKey(), List.copyOf(road.getValue())))
                .toList();
    }

    private static double round(double degrees) {
        return Math.round(degrees * 1e5) / 1e5;
    }
}
