package com.asierortiz.bidean.trips;

import com.asierortiz.bidean.shared.ClientAddress;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import java.time.Duration;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.Supplier;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Keeps the routing engine for the visitors who look their drive up, a few times each: one address
 * may ask for so many drives in a while, and the engine is asked only so many questions at once,
 * however many addresses they come from. The general limit on what an address may ask of the API in
 * a minute stands besides.
 */
@Component
class TripLimits {

    private final int perAddress;
    private final Duration window;
    private final Semaphore turns;
    private final Duration patience;
    /** Each address's drives in its current window, which starts with the first of them. */
    private final Cache<String, AtomicInteger> asked;

    TripLimits(
            @Value("${bidean.trips.per-address:30}") int perAddress,
            @Value("${bidean.trips.window:10m}") Duration window,
            @Value("${bidean.trips.at-once:4}") int atOnce,
            @Value("${bidean.trips.patience:500ms}") Duration patience) {
        this.perAddress = perAddress;
        this.window = window;
        this.turns = new Semaphore(atOnce);
        this.patience = patience;
        this.asked = Caffeine.newBuilder()
                .expireAfterWrite(window)
                .maximumSize(100_000)
                .build();
    }

    /**
     * Counts a drive asked for from an address.
     *
     * @return false when the address has asked for all it may until its window is over. The server's
     *     own network is never counted, as in the other limits.
     */
    boolean allows(@Nullable String remoteAddress) {
        return ClientAddress.counted(remoteAddress)
                .map(client -> asked.get(client, any -> new AtomicInteger()).incrementAndGet() <= perAddress)
                .orElse(true);
    }

    /** How long an address turned away has to wait, at the most. */
    Duration window() {
        return window;
    }

    /** Counts every address from nothing again: for a test that starts from nothing. */
    void forget() {
        asked.invalidateAll();
    }

    /**
     * Asks the engine in turn: when as many questions as it is asked at once are already with it,
     * this one waits a moment for one of them to come back.
     *
     * @throws EngineBusyException when none does in time
     */
    <T> T inTurn(Supplier<T> question) {
        try {
            if (!turns.tryAcquire(patience.toMillis(), TimeUnit.MILLISECONDS)) {
                throw new EngineBusyException();
            }
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new EngineBusyException();
        }
        try {
            return question.get();
        } finally {
            turns.release();
        }
    }

    /** The routing engine has as many questions in hand as it is asked at once. */
    static final class EngineBusyException extends RuntimeException {

        EngineBusyException() {
            super("The routing engine is busy");
        }
    }
}
