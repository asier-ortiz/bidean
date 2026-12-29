package com.asierortiz.bidean.courses;

import com.asierortiz.bidean.feeds.FeedPlace;
import com.asierortiz.bidean.feeds.FeedPlace.Kind;
import java.util.List;
import java.util.Set;
import java.util.function.Predicate;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Coordinate;

/**
 * Finds the place a point of a road is named after: the nearest town or village close by, else the
 * nearest hamlet closer still, else the nearest town or village farther away. A road between two
 * villages of one municipality is named after the villages, not twice after the municipality. A
 * district names no road's end: the city or town it is part of does.
 */
final class Places {

    static final double TOWN_NEAR_METRES = 2000;
    static final double HAMLET_NEAR_METRES = 1500;
    static final double TOWN_FAR_METRES = 10_000;

    private static final Set<Kind> TOWNS = Set.of(Kind.CITY, Kind.TOWN, Kind.VILLAGE);

    private final List<FeedPlace> places;

    Places(List<FeedPlace> places) {
        this.places = List.copyOf(places);
    }

    List<FeedPlace> all() {
        return places;
    }

    @Nullable String nameAt(Coordinate point) {
        String name = nearest(point, place -> TOWNS.contains(place.kind()), TOWN_NEAR_METRES);
        if (name == null) {
            name = nearest(point, place -> place.kind() == Kind.HAMLET, HAMLET_NEAR_METRES);
        }
        return name != null ? name : nearest(point, place -> TOWNS.contains(place.kind()), TOWN_FAR_METRES);
    }

    private @Nullable String nearest(Coordinate point, Predicate<FeedPlace> kind, double within) {
        FeedPlace nearest = null;
        double best = within;
        for (FeedPlace place : places) {
            if (kind.test(place)) {
                double distance = RoadCourse.metres(point, place.location().getCoordinate());
                if (distance <= best) {
                    best = distance;
                    nearest = place;
                }
            }
        }
        return nearest == null ? null : nearest.name();
    }
}
