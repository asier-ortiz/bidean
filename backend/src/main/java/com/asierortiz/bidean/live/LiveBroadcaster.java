package com.asierortiz.bidean.live;

import io.micrometer.core.instrument.Gauge;
import io.micrometer.core.instrument.MeterRegistry;
import java.io.IOException;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.event.ContextClosedEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * The open streams, and sending a message to all of them.
 *
 * <p>Each stream has a name, chosen by its page. Nothing tells the server that a browser has closed a
 * stream until a write to it fails, a heartbeat or two later; the name lets the page say so itself
 * ({@link #close}), and lets a page that reconnects after a cut take its own earlier stream's place
 * instead of being counted twice.
 */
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

    private final Map<String, Subscriber> subscribers = new ConcurrentHashMap<>();
    private final AtomicLong sequence = new AtomicLong();

    LiveBroadcaster(MeterRegistry registry) {
        Gauge.builder("bidean.live.streams", subscribers, Map::size)
                .description("Pages connected to the live stream")
                .register(registry);
    }

    /**
     * @param stream the stream's name; one already in use is its page coming back after a cut the
     *     server has not noticed, so the earlier stream is closed and this one takes its place
     * @return false when the server already has as many streams as it accepts
     */
    boolean subscribe(String stream, Subscriber subscriber) {
        if (subscribers.size() >= MAX_SUBSCRIBERS && !subscribers.containsKey(stream)) {
            return false;
        }
        Subscriber earlier = subscribers.put(stream, subscriber);
        if (earlier != null) {
            closeQuietly(earlier);
        }
        return true;
    }

    /** Forgets a stream that has ended, unless its name already belongs to the stream that replaced it. */
    void unsubscribe(String stream, Subscriber subscriber) {
        subscribers.remove(stream, subscriber);
    }

    /** Ends a stream whose page says it has closed it. A name nobody has is ignored. */
    void close(String stream) {
        Subscriber subscriber = subscribers.remove(stream);
        if (subscriber != null) {
            closeQuietly(subscriber);
        }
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
        subscribers.forEach((stream, subscriber) -> {
            subscribers.remove(stream, subscriber);
            closeQuietly(subscriber);
        });
    }

    @Scheduled(fixedRateString = "${bidean.live.heartbeat:25s}")
    void heartbeat() {
        forEachSubscriber(Subscriber::heartbeat);
    }

    private void forEachSubscriber(Delivery delivery) {
        subscribers.forEach((stream, subscriber) -> {
            try {
                delivery.deliver(subscriber);
            } catch (IOException | RuntimeException e) {
                // The page went away; its stream is dropped and the browser reconnects if it comes back.
                log.debug("Dropping a live stream: {}", e.getMessage());
                subscribers.remove(stream, subscriber);
                closeQuietly(subscriber);
            }
        });
    }

    /**
     * A stream that failed has often been closed already by the servlet container, which then refuses
     * to close it again (Tomcat throws once the request's async context has errored). Letting that
     * escape would stop the loop, and every stream after this one would miss the message.
     */
    private static void closeQuietly(Subscriber subscriber) {
        try {
            subscriber.close();
        } catch (RuntimeException e) {
            log.debug("A live stream was already closed: {}", e.getMessage());
        }
    }

    @FunctionalInterface
    private interface Delivery {
        void deliver(Subscriber subscriber) throws IOException;
    }
}
