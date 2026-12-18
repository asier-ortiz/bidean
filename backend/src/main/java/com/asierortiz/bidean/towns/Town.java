package com.asierortiz.bidean.towns;

import java.util.List;

/**
 * A municipality.
 *
 * @param slug its name in page URLs, e.g. {@code donostia-san-sebastian}
 * @param name the name it goes by, e.g. {@code Donostia/San Sebastián}
 * @param otherNames what else it is or was called and may be searched by: its Spanish and Basque names
 *     where the name it goes by does not show them ({@code Vitoria}, {@code Gasteiz}), and former ones
 *     the feeds still use ({@code Legutiano} for Legutio)
 */
public record Town(String slug, String name, List<String> otherNames, Province province) {}
