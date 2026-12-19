package com.asierortiz.bidean;

import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import java.time.Duration;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.stereotype.Component;

/**
 * The wrong passwords each address has tried on the admin area. Past a few, the address is turned
 * away before its next guess is even checked: a password is not something to try ten thousand of, and
 * checking one costs the server a hash made slow on purpose.
 *
 * <p>Counted by the address as it comes, the server's own network included: should a proxy in front
 * ever fail to say who the visitor is, the administrator can be kept out for a quarter of an hour,
 * which is better than letting everybody guess without end.
 */
@Component
class LoginAttempts {

    static final int MAX_FAILURES = 10;
    static final Duration WINDOW = Duration.ofMinutes(15);

    private final Cache<String, AtomicInteger> failures =
            Caffeine.newBuilder().expireAfterWrite(WINDOW).maximumSize(100_000).build();

    void failed(String address) {
        failures.get(address, any -> new AtomicInteger()).incrementAndGet();
    }

    boolean blocked(String address) {
        AtomicInteger count = failures.getIfPresent(address);
        return count != null && count.get() >= MAX_FAILURES;
    }
}
