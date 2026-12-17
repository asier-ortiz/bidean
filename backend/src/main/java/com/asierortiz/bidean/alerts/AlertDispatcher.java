package com.asierortiz.bidean.alerts;

import com.asierortiz.bidean.incidents.IncidentCleared;
import com.asierortiz.bidean.incidents.IncidentOpened;
import com.asierortiz.bidean.incidents.IncidentStarted;
import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.TravelDirection;
import io.micrometer.core.instrument.MeterRegistry;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.LinkedHashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatusCode;
import org.springframework.modulith.events.ApplicationModuleListener;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * Turns incident events into notifications: once per incident and subscription, only for incidents on
 * one of its alerts' roads, in their way and within their hours, and, when asked for, once more when
 * it clears.
 *
 * <p>Roadworks are many, planned and rarely news, and say nothing; unless they close the road, which
 * is news whatever closes it. Works and races are announced days ahead: they say nothing then, and
 * speak when they begin.
 */
@Component
class AlertDispatcher {

    private static final Logger log = LoggerFactory.getLogger(AlertDispatcher.class);
    static final ZoneId BASQUE_TIME = ZoneId.of("Europe/Madrid");

    /**
     * After a deployment every active incident is "opened" again; one that started this long ago is
     * not news. Works and events announced days ahead are not news yet either.
     */
    static final Duration NEWS_WINDOW = Duration.ofHours(1);

    static final Duration ANNOUNCED_AHEAD = Duration.ofMinutes(5);

    /** A subscription that keeps failing is dropped; one the push service says is gone, at once. */
    static final int MAX_FAILURES = 10;

    private final PushSubscriptions subscriptions;
    private final PushSender sender;
    private final JsonMapper json;
    private final Clock clock;
    private final MeterRegistry registry;

    AlertDispatcher(
            PushSubscriptions subscriptions, PushSender sender, JsonMapper json, Clock clock, MeterRegistry registry) {
        this.subscriptions = subscriptions;
        this.sender = sender;
        this.json = json;
        this.clock = clock;
        this.registry = registry;
        // Registered up front, so that the dashboard shows zero rather than nothing.
        for (String outcome : new String[] {"sent", "gone", "failed"}) {
            registry.counter("bidean.push.notifications", "outcome", outcome);
        }
    }

    @ApplicationModuleListener
    void on(IncidentOpened event) {
        notifyOf(event);
    }

    @ApplicationModuleListener
    void on(IncidentStarted event) {
        notifyOf(event.incident());
    }

    private void notifyOf(IncidentOpened event) {
        Instant now = clock.instant();
        if ((event.type() == IncidentType.ROADWORKS && !event.closesRoad())
                || event.road() == null
                || event.validFrom().isBefore(now.minus(NEWS_WINDOW))
                || event.validFrom().isAfter(now.plus(ANNOUNCED_AHEAD))) {
            return;
        }
        LocalDateTime local = LocalDateTime.ofInstant(now, BASQUE_TIME);
        for (PushSubscription subscription : subscriptions.all()) {
            AlertMatcher.match(
                            subscription.alerts(),
                            event.road(),
                            event.kmFrom(),
                            event.kmTo(),
                            event.travelDirection(),
                            local)
                    .filter(alert -> subscriptions.recordDelivery(subscription.id(), event.incidentId(), "OPENED"))
                    .ifPresent(alert -> deliver(
                            subscription,
                            notification(
                                    event.closesRoad()
                                            ? AlertMessages.closed(
                                                    subscription.lang(),
                                                    event.type(),
                                                    event.road().value())
                                            : AlertMessages.opened(
                                                    subscription.lang(),
                                                    event.type(),
                                                    event.road().value()),
                                    AlertMessages.body(event.kmFrom(), alert.name()),
                                    event.incidentId(),
                                    AlertMessages.roadUrl(
                                            subscription.lang(), event.road().value()),
                                    subscription.lang())));
        }
    }

    @ApplicationModuleListener
    void on(IncidentCleared event) {
        // Roadworks included: only those that closed the road were told of, and only what was told
        // of is told to have cleared.
        if (event.road() == null) {
            return;
        }
        for (PushSubscription subscription : subscriptions.all()) {
            if (!subscriptions.delivered(subscription.id(), event.incidentId(), "OPENED")) {
                continue;
            }
            subscription.alerts().stream()
                    .filter(Alert::cleared)
                    .filter(alert -> AlertMatcher.onStretches(alert, event.road(), null, null, TravelDirection.UNKNOWN))
                    .findFirst()
                    .filter(alert -> subscriptions.recordDelivery(subscription.id(), event.incidentId(), "CLEARED"))
                    .ifPresent(alert -> deliver(
                            subscription,
                            notification(
                                    AlertMessages.cleared(
                                            subscription.lang(),
                                            event.type(),
                                            event.road().value()),
                                    alert.name(),
                                    event.incidentId(),
                                    AlertMessages.roadUrl(
                                            subscription.lang(), event.road().value()),
                                    subscription.lang())));
        }
    }

    /** A notification right away, so the visitor can see alerts work. */
    boolean test(PushSubscription subscription) {
        return deliver(
                subscription,
                notification(
                        AlertMessages.test(subscription.lang()),
                        AlertMessages.testBody(subscription.lang()),
                        "test",
                        AlertMessages.homeUrl(subscription.lang()),
                        subscription.lang()));
    }

    private boolean deliver(PushSubscription subscription, byte[] message) {
        HttpStatusCode status = sender.send(subscription, message);
        String outcome =
                status.is2xxSuccessful() ? "sent" : status.value() == 404 || status.value() == 410 ? "gone" : "failed";
        registry.counter("bidean.push.notifications", "outcome", outcome).increment();
        if (status.is2xxSuccessful()) {
            subscriptions.succeeded(subscription.id());
            return true;
        }
        if (status.value() == 404 || status.value() == 410) {
            log.info("Push subscription {} is gone ({}); removing it", subscription.id(), status.value());
            subscriptions.remove(subscription.id());
        } else if (subscriptions.failed(subscription.id()) >= MAX_FAILURES) {
            log.warn("Push subscription {} failed {} times in a row; removing it", subscription.id(), MAX_FAILURES);
            subscriptions.remove(subscription.id());
        }
        return false;
    }

    /**
     * The payload the Angular service worker shows: title, body, and the page to open when the
     * notification is tapped. The tag makes a later notice about the same incident replace the first.
     */
    private byte[] notification(String title, String body, String tag, String url, String lang) {
        Map<String, Object> notification = new LinkedHashMap<>();
        notification.put("title", title);
        notification.put("body", body);
        notification.put("tag", tag);
        notification.put("icon", "/" + lang + "/icons/icon-192.png");
        notification.put("badge", "/" + lang + "/icons/badge-96.png");
        notification.put("lang", lang);
        notification.put(
                "data",
                Map.of(
                        "onActionClick",
                        Map.of("default", Map.of("operation", "navigateLastFocusedOrOpen", "url", url))));
        return json.writeValueAsBytes(Map.of("notification", notification));
    }
}
