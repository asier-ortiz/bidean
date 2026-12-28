/**
 * Feeds: the only module that talks to the outside sources (the DATEX II feed of the Basque Traffic
 * Directorate, the Open Data Euskadi traffic API, and OpenStreetMap for the course of each road), and
 * to Bidean's own routing engine, which works on OpenStreetMap's roads.
 *
 * <p>It works as an anti-corruption layer: what leaves this package is already normalised (canonical
 * road codes, kilometres, Bidean's incident types), so no other module knows how each source spells
 * things. It also records when each feed last answered, for the freshness endpoint.
 */
@NullMarked
package com.asierortiz.bidean.feeds;

import org.jspecify.annotations.NullMarked;
