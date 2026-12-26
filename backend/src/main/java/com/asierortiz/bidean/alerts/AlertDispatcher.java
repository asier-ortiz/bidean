package com.asierortiz.bidean.alerts;

import com.asierortiz.bidean.alerts.PushSubscriptions.Told;
import com.asierortiz.bidean.feeds.FeedHealth;
import com.asierortiz.bidean.incidents.IncidentCleared;
import com.asierortiz.bidean.incidents.IncidentOpened;
import com.asierortiz.bidean.incidents.IncidentsInForce;
import com.asierortiz.bidean.incidents.PublicationApplied;
import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.shared.TravelDirection;
import io.micrometer.core.instrument.MeterRegistry;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.EnumSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.locks.ReentrantLock;
import java.util.stream.Collectors;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpStatusCode;
import org.springframework.modulith.events.ApplicationModuleListener;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * Tells each browser, while the hours of one of its alerts are open, of what is in force on its roads
 * and in its way: once per incident, once more if what it was told of comes to close the road, and,
 * when asked for, once more when it clears.
 *
 * <p>It tells of what is there, not of what begins. Hours that open at seven find the accident of ten
 * to seven still on the road, and whoever turns alerts on is told within the minute of what is on
 * their roads. So it looks again after every publication of the live feed and, for the hours that open
 * between two of them, every minute besides ({@link AlertSchedule}).
 *
 * <p>Roadworks are many, planned and rarely news, and say nothing; unless they close the road, which
 * is news whatever closes it. Works and races are announced days ahead: they are not in force until
 * they begin. And while the live feed is stale nothing is told at all: what it still lists may have
 * changed on the roads since.
 */
@Component
class AlertDispatcher {

    private static final Logger log = LoggerFactory.getLogger(AlertDispatcher.class);
    static final ZoneId BASQUE_TIME = ZoneId.of("Europe/Madrid");

    static final String OPENED = "OPENED";
    static final String CLOSED = "CLOSED";
    static final String CLEARED = "CLEARED";

    /**
     * An accident, a breakdown, an obstacle or a queue published this long may well be over: the
     * publisher withdraws some of them hours late. Of the 106 that cleared in production on 20 and 21
     * Dec 2026, 71 went within two hours, and 25 of the 35 left stayed past four, most of them until
     * the night's sweep. The web says "may be over" from four hours on; a notification vouches for
     * more than a card in a list does, and stops sooner.
     */
    static final Duration UNPLANNED_NEWS_FOR = Duration.ofHours(2);

    /**
     * Anything else that leaves the road open: snow on it since the small hours is still news at
     * seven, a restriction of last week is not.
     */
    static final Duration NEWS_FOR = Duration.ofHours(12);

    private static final Set<IncidentType> UNPLANNED = EnumSet.of(
            IncidentType.ACCIDENT, IncidentType.BREAKDOWN, IncidentType.OBSTRUCTION, IncidentType.CONGESTION);

    /** What a driver most needs to know about comes first, as on the web's lists. */
    private static final List<IncidentType> BY_RANK = List.of(
            IncidentType.ACCIDENT,
            IncidentType.CLOSURE,
            IncidentType.BREAKDOWN,
            IncidentType.OBSTRUCTION,
            IncidentType.CONGESTION,
            IncidentType.WEATHER,
            IncidentType.EVENT,
            IncidentType.ROADWORKS,
            IncidentType.OTHER);

    /** A closed road, then by kind, then the most recent. */
    static final Comparator<IncidentOpened> MOST_SERIOUS_FIRST = Comparator.comparing(
                    (IncidentOpened incident) -> !incident.closesRoad())
            .thenComparing(incident -> BY_RANK.indexOf(incident.type()))
            .thenComparing(IncidentOpened::validFrom, Comparator.reverseOrder());

    /**
     * How many notifications one look sends a browser one by one. Hours that open on a bad morning, or
     * alerts turned on with forty roads followed, would otherwise ring once per incident: what is left
     * goes in one notification more, which counts it.
     */
    static final int AT_ONCE = 3;

    /** A subscription that keeps failing is dropped; one the push service says is gone, at once. */
    static final int MAX_FAILURES = 10;

    private final PushSubscriptions subscriptions;
    private final PushSender sender;
    private final IncidentsInForce inForce;
    private final FeedHealth feeds;
    private final JsonMapper json;
    private final Clock clock;
    private final MeterRegistry registry;

    /** One look at a time: the minute's and a publication's may come together. */
    private final ReentrantLock looking = new ReentrantLock();

    AlertDispatcher(
            PushSubscriptions subscriptions,
            PushSender sender,
            IncidentsInForce inForce,
            FeedHealth feeds,
            JsonMapper json,
            Clock clock,
            MeterRegistry registry) {
        this.subscriptions = subscriptions;
        this.sender = sender;
        this.inForce = inForce;
        this.feeds = feeds;
        this.json = json;
        this.clock = clock;
        this.registry = registry;
        // Registered up front, so that the dashboard shows zero rather than nothing.
        for (String outcome : new String[] {"sent", "gone", "failed"}) {
            registry.counter("bidean.push.notifications", "outcome", outcome);
        }
    }

    /** What is in force has just changed, or may have. */
    @ApplicationModuleListener
    void on(PublicationApplied event) {
        reconcile();
    }

    /**
     * Looks at what is in force on the roads of every browser whose hours are open, and tells each of
     * what it has not heard. Telling twice is not possible: what has been told is written down before
     * it is sent, once per subscription, incident and kind.
     */
    void reconcile() {
        looking.lock();
        try {
            tellWhatIsInForce();
        } finally {
            looking.unlock();
        }
    }

    private void tellWhatIsInForce() {
        Instant now = clock.instant();
        LocalDateTime local = LocalDateTime.ofInstant(now, BASQUE_TIME);
        List<Listening> listening = new ArrayList<>();
        for (PushSubscription subscription : subscriptions.all()) {
            List<Alert> open = subscription.alerts().stream()
                    .filter(alert -> AlertMatcher.inWindow(alert, local))
                    .toList();
            if (!open.isEmpty()) {
                listening.add(new Listening(subscription, open));
            }
        }
        if (listening.isEmpty() || feeds.liveTrafficStale()) {
            return;
        }
        Set<RoadCode> roads = listening.stream()
                .flatMap(one -> one.open().stream())
                .flatMap(alert -> alert.legs().stream())
                .flatMap(leg -> RoadCode.parse(leg.road()).stream())
                .collect(Collectors.toSet());
        List<IncidentOpened> news = inForce.on(roads).stream()
                .filter(incident -> isNews(incident, now))
                .sorted(MOST_SERIOUS_FIRST)
                .toList();
        if (news.isEmpty()) {
            return;
        }
        Set<Told> told =
                subscriptions.told(news.stream().map(IncidentOpened::incidentId).toList());
        ZonedDateTime today = now.atZone(BASQUE_TIME);
        for (Listening one : listening) {
            tell(one, news, told, today);
        }
    }

    /**
     * Worth a notification now: on a road, and neither roadworks that leave it open nor there for so
     * long that it may be over, or is news no more. What closes the road is news for as long as it
     * does; a junction's slip road that is closed leaves the road open.
     */
    static boolean isNews(IncidentOpened incident, Instant now) {
        if (incident.road() == null || incident.validFrom().isAfter(now)) {
            return false;
        }
        if (incident.closesRoad()) {
            return true;
        }
        if (incident.type() == IncidentType.ROADWORKS) {
            return false;
        }
        Duration newsFor = UNPLANNED.contains(incident.type()) ? UNPLANNED_NEWS_FOR : NEWS_FOR;
        return !incident.validFrom().isBefore(now.minus(newsFor));
    }

    /**
     * Tells one browser of what it has not heard, the most serious first: an incident it knows nothing
     * of, and one it was told of while the road was open that closes it now.
     */
    private void tell(Listening one, List<IncidentOpened> news, Set<Told> told, ZonedDateTime today) {
        PushSubscription subscription = one.subscription();
        String lang = subscription.lang();
        List<IncidentOpened> unheard = news.stream()
                .filter(incident -> concerns(one.open(), incident))
                .filter(incident -> {
                    boolean closed = told.contains(new Told(subscription.id(), incident.incidentId(), CLOSED));
                    boolean opened = told.contains(new Told(subscription.id(), incident.incidentId(), OPENED));
                    return incident.closesRoad() ? !closed : !closed && !opened;
                })
                .toList();
        int sent = 0;
        List<IncidentOpened> counted = new ArrayList<>();
        for (IncidentOpened incident : unheard) {
            String kind = incident.closesRoad() ? CLOSED : OPENED;
            if (!subscriptions.recordDelivery(subscription.id(), incident.incidentId(), kind)) {
                continue;
            }
            if (sent == AT_ONCE) {
                counted.add(incident);
                continue;
            }
            sent++;
            String road = incident.road().value();
            boolean delivered = deliver(
                    subscription,
                    notification(
                            incident.closesRoad()
                                    ? AlertMessages.closed(lang, incident.type(), road)
                                    : AlertMessages.opened(lang, incident.type(), road),
                            AlertMessages.where(lang, incident, today),
                            incident.incidentId(),
                            AlertMessages.incidentUrl(lang, road, incident.incidentId()),
                            lang));
            if (!delivered) {
                // Gone, or its push service is not answering: the rest waits for the next look.
                return;
            }
        }
        if (!counted.isEmpty()) {
            deliver(
                    subscription,
                    notification(
                            AlertMessages.more(lang, counted.size()),
                            counted.stream()
                                    .map(incident -> incident.road().value())
                                    .distinct()
                                    .collect(Collectors.joining(", ")),
                            "more",
                            AlertMessages.homeUrl(lang),
                            lang));
        }
    }

    private static boolean concerns(List<Alert> open, IncidentOpened incident) {
        return open.stream()
                .anyMatch(alert -> AlertMatcher.onStretches(
                        alert, incident.road(), incident.kmFrom(), incident.kmTo(), incident.travelDirection()));
    }

    /**
     * Said to whoever was told of the incident, asked to hear of its end and is still listening: the
     * hours a browser chose are the only ones it is rung in, and the publisher withdraws some
     * incidents in the small hours, long after the road cleared.
     */
    @ApplicationModuleListener
    void on(IncidentCleared event) {
        // Roadworks included: only those that closed the road were told of, and only what was told
        // of is told to have cleared.
        if (event.road() == null) {
            return;
        }
        LocalDateTime local = LocalDateTime.ofInstant(clock.instant(), BASQUE_TIME);
        for (PushSubscription subscription : subscriptions.all()) {
            boolean listening = subscription.alerts().stream()
                    .filter(Alert::cleared)
                    .filter(alert -> AlertMatcher.inWindow(alert, local))
                    .anyMatch(alert ->
                            AlertMatcher.onStretches(alert, event.road(), null, null, TravelDirection.UNKNOWN));
            if (!listening
                    || !subscriptions.toldOf(subscription.id(), event.incidentId())
                    || !subscriptions.recordDelivery(subscription.id(), event.incidentId(), CLEARED)) {
                continue;
            }
            String lang = subscription.lang();
            String road = event.road().value();
            deliver(
                    subscription,
                    notification(
                            AlertMessages.cleared(lang, event.type(), road),
                            AlertMessages.clearedBody(lang),
                            event.incidentId(),
                            AlertMessages.incidentUrl(lang, road, event.incidentId()),
                            lang));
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
        if (!body.isBlank()) {
            notification.put("body", body);
        }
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

    /** A browser and those of its alerts whose hours are open now. */
    private record Listening(PushSubscription subscription, List<Alert> open) {}
}
