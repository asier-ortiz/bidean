package com.asierortiz.bidean.feeds;

import java.util.List;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.MultiPolygon;

/**
 * A municipality as OpenStreetMap maps it: its names and the ground it covers.
 *
 * @param ineCode the National Statistics Institute's five digits for it, e.g. {@code 48020}; the first
 *     two are its province's
 * @param name the name it goes by, a bilingual one written as the feeds write them ({@code
 *     Arrasate/Mondragón})
 * @param otherNames what else it is or was called: its Spanish and Basque names ({@code Mondragón},
 *     {@code Arrasate}) and former ones ({@code Legutiano} for Legutio), which the feeds still write
 * @param population inhabitants, when known: which of two towns a short name means first
 * @param area in WGS 84 (SRID 4326), with its enclaves and without the ground others hold inside it
 */
public record FeedTown(
        String ineCode,
        String name,
        List<String> otherNames,
        @Nullable Integer population,
        MultiPolygon area) {}
