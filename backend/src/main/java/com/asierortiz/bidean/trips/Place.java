package com.asierortiz.bidean.trips;

import com.asierortiz.bidean.towns.Province;
import java.util.List;
import org.jspecify.annotations.Nullable;

/**
 * A place a drive may start or end at: a city, a town, a village or a hamlet, or a district of one.
 *
 * @param slug what it goes by in addresses, its own alone: its name, with its municipality's when
 *     another place has the same one ({@code ibarra-orozko})
 * @param name the name it goes by
 * @param otherNames what else it is or was called, to search it by; not shown as its name
 * @param town the municipality it lies in, which tells apart two places of one name; null where no
 *     municipality is known
 * @param longitude WGS 84, as OpenStreetMap places it
 * @param latitude WGS 84
 */
record Place(
        String slug,
        String name,
        List<String> otherNames,
        Kind kind,
        @Nullable PlaceTown town,
        @Nullable Province province,
        double longitude,
        double latitude) {

    /**
     * As OpenStreetMap sorts populated places: those that stand on their own, from the largest to the
     * smallest, and then the districts of a city or town, likewise.
     */
    enum Kind {
        CITY,
        TOWN,
        VILLAGE,
        HAMLET,
        SUBURB,
        QUARTER,
        NEIGHBOURHOOD
    }

    /**
     * @param slug the municipality's name in page addresses
     * @param name the name it goes by
     */
    record PlaceTown(String slug, String name) {}
}
