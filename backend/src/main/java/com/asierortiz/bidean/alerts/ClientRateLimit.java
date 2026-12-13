package com.asierortiz.bidean.alerts;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.stereotype.Component;

/**
 * Caps how often one client may create subscriptions or ask for test notifications: each one makes
 * this server write to the database and call a push service. A fixed window per address is enough at
 * this scale; behind the reverse proxy the address is the client's (server.forward-headers-strategy).
 */
@Component
class ClientRateLimit {

    static final int MAX_PER_WINDOW = 20;
    static final Duration WINDOW = Duration.ofHours(1);

    private final Cache<String, AtomicInteger> counts =
            Caffeine.newBuilder().expireAfterWrite(WINDOW).maximumSize(100_000).build();

    /** @return false when the client has used up its window */
    boolean tryAcquire(String client) {
        return counts.get(client, any -> new AtomicInteger()).incrementAndGet() <= MAX_PER_WINDOW;
    }
}
