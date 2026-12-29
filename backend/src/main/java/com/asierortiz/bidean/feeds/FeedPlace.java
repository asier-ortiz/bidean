package com.asierortiz.bidean.feeds;

import java.util.List;
import org.locationtech.jts.geom.Point;

/**
 * A place as OpenStreetMap maps it, by its name: a city, town, village or hamlet, a district of one
 * of them, or somewhere people drive to that is none of those, as an airport or a hospital is.
 *
 * @param name the name it goes by, often the Basque one alone: Zazpikaleak
 * @param location in WGS 84 (SRID 4326)
 * @param otherNames what else it is or was called, to search it by: its Spanish and Basque names where
 *     the one it goes by is neither or only one of them (Casco Viejo), and others it has or had
 */
public record FeedPlace(String name, Kind kind, Point location, List<String> otherNames) {

    public FeedPlace {
        otherNames = List.copyOf(otherNames);
    }

    /** A place with the one name. */
    public FeedPlace(String name, Kind kind, Point location) {
        this(name, kind, location, List.of());
    }

    /**
     * The populated places by OpenStreetMap's {@code place} values, those that stand on their own from
     * the largest to the smallest and then the districts of a city or town, likewise; and then what
     * people drive to that nobody lives in. In the order they came to be imported, which what goes by
     * a kind's rank counts on: a new kind goes at the end.
     */
    public enum Kind {
        CITY,
        TOWN,
        VILLAGE,
        HAMLET,
        SUBURB,
        QUARTER,
        NEIGHBOURHOOD,
        /** An airport with flights for passengers. */
        AIRPORT,
        HOSPITAL,
        /** A university's grounds, not a building of one among the streets. */
        CAMPUS,
        /** An industrial estate, a port or a plant as large as one. */
        INDUSTRIAL;

        /** Whether it is a populated place of its own: a city, a town, a village or a hamlet. */
        public boolean standsAlone() {
            return this == CITY || this == TOWN || this == VILLAGE || this == HAMLET;
        }

        /** Whether it is a part of a city or town, and no place of its own. */
        public boolean district() {
            return this == SUBURB || this == QUARTER || this == NEIGHBOURHOOD;
        }

        /** Whether it is somewhere people drive to and nobody lives in. */
        public boolean destination() {
            return this == AIRPORT || this == HOSPITAL || this == CAMPUS || this == INDUSTRIAL;
        }
    }
}
