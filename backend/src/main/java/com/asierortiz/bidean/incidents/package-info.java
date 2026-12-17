/**
 * Incidents: what is happening on the roads right now, and for how long it lasted.
 *
 * <p>Every few minutes the live DATEX publication is reconciled with the incidents already known: new
 * situations open incidents, edited ones update them, and situations missing from two consecutive
 * publications clear them. Each change is published as an event ({@link
 * com.asierortiz.bidean.incidents.IncidentOpened}, {@link com.asierortiz.bidean.incidents.IncidentUpdated},
 * {@link com.asierortiz.bidean.incidents.IncidentCleared}) for the live view and the alerts to react.
 *
 * <p>The feed names the destination of the traffic an incident affects ({@code BILBAO}, {@code AMBOS});
 * placed on the road through the history's kilometre points and towns, it becomes a {@link
 * com.asierortiz.bidean.shared.TravelDirection}, so that a road followed one way can leave out the other.
 */
@NullMarked
package com.asierortiz.bidean.incidents;

import org.jspecify.annotations.NullMarked;
