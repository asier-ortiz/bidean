package com.asierortiz.bidean.live;

import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import java.io.IOException;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.ContextClosedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/** The open streams, and sending a message to all of them. */
@Component
class LiveBroadcaster implements LiveStreams {

    private static final Logger log = LoggerFactory.getLogger(LiveBroadcaster.class);

    /** One stream per open tab; past this, new ones are turned away rather than starving the server. */
    static final int MAX_SUBSCRIBERS = 2_000;

    /** One open stream, whatever carries it. */
    interface Subscriber {

        void send(long id, LiveMessage message) throws IOException;

        /** Proves the connection alive to proxies that close quiet ones. */
        void heartbeat() throws IOException;

        void close();
    }

    private final Set<Subscriber> subscribers = ConcurrentHashMap.newKeySet();
    private final AtomicLong sequence = new AtomicLong();

    LiveBroadcaster(MeterRegistry registry) {
        Gauge.builder("bidean.live.streams", subscribers, Set::size)
                .description("Pages connected to the live stream")
                .register(registry);
    }

    /** @return false when the server already has as many streams as it accepts */
    boolean subscribe(Subscriber subscriber) {
        if (subscribers.size() >= MAX_SUBSCRIBERS) {
            return false;
        }
        subscribers.add(subscriber);
        return true;
    }

    void unsubscribe(Subscriber subscriber) {
        subscribers.remove(subscriber);
    }

    int size() {
        return subscribers.size();
    }

    @Override
    public int open() {
        return size();
    }

    void broadcast(LiveMessage message) {
        long id = sequence.incrementAndGet();
        forEachSubscriber(subscriber -> subscriber.send(id, message));
    }

    /**
     * Ends every stream as soon as the application starts shutting down. Graceful shutdown waits for
     * open requests, and a stream never finishes on its own: without this, every deployment would
     * wait out the full grace period. Browsers reconnect to the new instance by themselves.
     */
    @EventListener(ContextClosedEvent.class)
    void closeAll() {
        for (Subscriber subscriber : subscribers) {
            subscribers.remove(subscriber);
            subscriber.close();
        }
    }

    @Scheduled(fixedRateString = "${bidean.live.heartbeat:25s}")
    void heartbeat() {
        forEachSubscriber(Subscriber::heartbeat);
    }

    private void forEachSubscriber(Delivery delivery) {
        for (Subscriber subscriber : subscribers) {
            try {
                delivery.deliver(subscriber);
            } catch (IOException | RuntimeException e) {
                // The page went away; its stream is dropped and the browser reconnects if it comes back.
                log.debug("Dropping a live stream: {}", e.getMessage());
                subscribers.remove(subscriber);
                subscriber.close();
            }
        }
    }

    @FunctionalInterface
    private interface Delivery {
        void deliver(Subscriber subscriber) throws IOException;
    }
}
