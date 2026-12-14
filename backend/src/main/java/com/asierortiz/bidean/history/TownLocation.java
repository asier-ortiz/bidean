package com.asierortiz.bidean.history;

/**
 * Where a municipality lies, by the median position of the incidents recorded in it: on its roads,
 * rather than at its town hall.
 *
 * @param name as the history spells it, e.g. {@code Donostia / San Sebastián}
 * @param longitude WGS 84
 * @param latitude WGS 84
 */
public record TownLocation(String name, double longitude, double latitude) {}
