package com.asierortiz.bidean.towns;

import java.util.List;
import java.util.Optional;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.MultiPolygon;

/** The municipalities and the ground each covers, from OpenStreetMap (© OpenStreetMap contributors, ODbL). */
public interface TownAreas {

    /** Every municipality, by name. */
    List<Town> all();

    /**
     * A municipality by its slug, or by one of the shorter ones it may be looked for under ({@code
     * donostia} and {@code san-sebastian} for {@code donostia-san-sebastian}).
     */
    Optional<Town> find(String slug);

    /**
     * The municipality a feed means by a name, however it spells it: {@code Donostia-San Sebastián},
     * {@code ARRASATE/MONDRAGÓN}, {@code Salvatierra/Agurain} for Agurain/Salvatierra. Empty for a name
     * no municipality has, or two could have.
     */
    Optional<Town> named(String name);

    /** The municipalities a point lies in, or a line runs through; in WGS 84. Empty outside all of them. */
    List<Town> crossedBy(Geometry geometry);

    /** The municipalities of a province, by name. */
    List<Town> in(Province province);

    /**
     * The ground a province covers, in WGS 84: that of its municipalities together, so without the
     * enclaves other provinces hold within it or the common lands no municipality does. Empty while
     * none of its municipalities is known.
     */
    Optional<MultiPolygon> area(Province province);

    /** The ground a municipality covers, in WGS 84; empty for a slug that is not one's own. */
    Optional<MultiPolygon> area(String slug);
}
