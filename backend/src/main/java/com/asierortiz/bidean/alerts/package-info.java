/**
 * Alerts: optional Web Push notifications when something happens on one of the roads a visitor follows,
 * in the way they follow it and within the hours they choose. Subscriptions are anonymous (a push
 * endpoint, its keys and the roads to watch)
 * and managed with a token only the subscribing browser holds; notifications are encrypted and signed
 * with the standard Web Push protocol, implemented with the JDK's own cryptography.
 */
@NullMarked
package com.asierortiz.bidean.alerts;

import org.jspecify.annotations.NullMarked;
