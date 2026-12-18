/**
 * The weather warnings of Euskalmet, the Basque weather agency, from its API on Open Data Euskadi.
 * Unlike the other sources it asks who is calling: each request carries a token signed with a private
 * key the service issues, so nothing is read until one has been given.
 */
@NullMarked
package com.asierortiz.bidean.feeds.euskalmet;

import org.jspecify.annotations.NullMarked;
