/**
 * Incidents: what is happening on the roads right now, and for how long it lasted.
 *
 * <p>Every few minutes the live DATEX publication is reconciled with the incidents already known: new
 * situations open incidents, edited ones update them, and situations missing from two consecutive
 * publications clear them. Each change is published as an event ({@link
 * com.asierortiz.bidean.incidents.IncidentOpened}, {@link com.asierortiz.bidean.incidents.IncidentUpdated},
 * {@link com.asierortiz.bidean.incidents.IncidentCleared}) for the live view and the alerts to react.
 */
@NullMarked
package com.asierortiz.bidean.incidents;

import org.jspecify.annotations.NullMarked;
