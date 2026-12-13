package com.asierortiz.bidean.alerts;

import com.asierortiz.bidean.shared.RoadCode;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.Optional;
import org.jspecify.annotations.Nullable;

/** Which of a subscription's alerts an incident concerns right now. Pure logic, unit-tested. */
final class AlertMatcher {

    private AlertMatcher() {}

    /** The first alert whose stretches include the incident and whose window includes {@code now}. */
    static Optional<Alert> match(
            Iterable<Alert> alerts,
            @Nullable RoadCode road,
            @Nullable Double kmFrom,
            @Nullable Double kmTo,
            LocalDateTime now) {
        for (Alert alert : alerts) {
            if (onStretches(alert, road, kmFrom, kmTo) && inWindow(alert, now)) {
                return Optional.of(alert);
            }
        }
        return Optional.empty();
    }

    /** The first alert whose stretches include the incident, whatever the time. */
    static Optional<Alert> onTrip(
            Iterable<Alert> alerts, @Nullable RoadCode road, @Nullable Double kmFrom, @Nullable Double kmTo) {
        for (Alert alert : alerts) {
            if (onStretches(alert, road, kmFrom, kmTo)) {
                return Optional.of(alert);
            }
        }
        return Optional.empty();
    }

    /**
     * An incident without a kilometre could be anywhere on its road, so it counts, as on the trips page.
     */
    static boolean onStretches(Alert alert, @Nullable RoadCode road, @Nullable Double kmFrom, @Nullable Double kmTo) {
        if (road == null) {
            return false;
        }
        for (Alert.Leg leg : alert.legs()) {
            if (!RoadCode.parse(leg.road()).map(road::equals).orElse(false)) {
                continue;
            }
            if (kmFrom == null) {
                return true;
            }
            double low = Math.min(kmFrom, kmTo == null ? kmFrom : kmTo);
            double high = Math.max(kmFrom, kmTo == null ? kmFrom : kmTo);
            double start = leg.from() == null
                    ? Double.NEGATIVE_INFINITY
                    : Math.min(leg.from(), leg.to() == null ? leg.from() : leg.to());
            double end = leg.to() == null
                    ? Double.POSITIVE_INFINITY
                    : Math.max(leg.to(), leg.from() == null ? leg.to() : leg.from());
            if (low <= end && high >= start) {
                return true;
            }
        }
        return false;
    }

    /** Days and hours in local time; a window ending before it starts runs past midnight into the next day. */
    static boolean inWindow(Alert alert, LocalDateTime now) {
        LocalTime time = now.toLocalTime();
        int today = now.getDayOfWeek().getValue();
        if (!alert.from().isAfter(alert.to())) {
            return alert.days().contains(today) && !time.isBefore(alert.from()) && time.isBefore(alert.to());
        }
        int yesterday = today == 1 ? 7 : today - 1;
        return (alert.days().contains(today) && !time.isBefore(alert.from()))
                || (alert.days().contains(yesterday) && time.isBefore(alert.to()));
    }
}
