package com.asierortiz.bidean.alerts;

import java.util.List;
import java.util.UUID;

/**
 * A browser's subscription and what it wants to hear about.
 *
 * @param p256dh the browser's P-256 public key, base64url
 * @param auth the browser's authentication secret, base64url
 * @param lang language of its notifications: es, eu or en
 */
record PushSubscription(UUID id, String endpoint, String p256dh, String auth, String lang, List<Alert> alerts) {}
