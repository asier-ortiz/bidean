package com.asierortiz.bidean.alerts;

import java.time.Instant;

/** The alerts, for the admin area. */
public interface AlertStatistics {

    long subscriptions();

    /** Notifications about incidents sent since {@code since}. */
    long notificationsSince(Instant since);
}
