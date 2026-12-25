package com.asierortiz.bidean.alerts;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Looks at the roads every minute, besides after every publication of the live feed: the feed
 * publishes every ten minutes, and hours that open at seven, or alerts turned on at ten past, should
 * not wait for its next publication to hear of what is already there.
 */
@Component
class AlertSchedule {

    private static final Logger log = LoggerFactory.getLogger(AlertSchedule.class);

    private final AlertDispatcher dispatcher;

    AlertSchedule(AlertDispatcher dispatcher) {
        this.dispatcher = dispatcher;
    }

    @Scheduled(
            fixedDelayString = "${bidean.alerts.check-interval}",
            initialDelayString = "${bidean.alerts.initial-delay:1m}")
    void check() {
        try {
            dispatcher.reconcile();
        } catch (RuntimeException e) {
            // The database or a push service did not answer: the next look tells what this one did not.
            log.warn("Alerts not checked: {}", e.getMessage());
        }
    }
}
