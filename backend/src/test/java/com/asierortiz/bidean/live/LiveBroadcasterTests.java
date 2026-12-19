package com.asierortiz.bidean.live;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

import com.asierortiz.bidean.live.LiveMessage.IncidentUpdatedMessage;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.Test;

class LiveBroadcasterTests {

    final LiveBroadcaster broadcaster = new LiveBroadcaster(new SimpleMeterRegistry());

    @Test
    void sendsEveryMessageToEveryStreamWithIncreasingIds() {
        RecordingSubscriber first = new RecordingSubscriber();
        RecordingSubscriber second = new RecordingSubscriber();
        broadcaster.subscribe("first", first);
        broadcaster.subscribe("second", second);

        broadcaster.broadcast(updated("GUID_1"));
        broadcaster.broadcast(updated("GUID_2"));

        assertThat(first.received).containsExactly("1:GUID_1", "2:GUID_2");
        assertThat(second.received).containsExactly("1:GUID_1", "2:GUID_2");
    }

    @Test
    void dropsStreamsThatFailAndKeepsTheOthers() {
        RecordingSubscriber healthy = new RecordingSubscriber();
        RecordingSubscriber gone = new RecordingSubscriber();
        gone.broken = true;
        broadcaster.subscribe("healthy", healthy);
        broadcaster.subscribe("gone", gone);

        broadcaster.broadcast(updated("GUID_1"));
        broadcaster.heartbeat();

        assertThat(broadcaster.size()).isEqualTo(1);
        assertThat(gone.closed).isTrue();
        assertThat(healthy.received).containsExactly("1:GUID_1");
        assertThat(healthy.heartbeats).isEqualTo(1);
    }

    @Test
    void keepsGoingWhenAFailedStreamCannotBeClosedEither() {
        List<RecordingSubscriber> healthy = new ArrayList<>();
        for (int i = 0; i < 5; i++) {
            healthy.add(new RecordingSubscriber());
            broadcaster.subscribe("healthy-" + i, healthy.getLast());
        }
        RecordingSubscriber errored = new RecordingSubscriber();
        errored.broken = true;
        errored.closeFails = true;
        broadcaster.subscribe("errored", errored);

        assertThatCode(broadcaster::heartbeat).doesNotThrowAnyException();

        assertThat(healthy)
                .allSatisfy(subscriber -> assertThat(subscriber.heartbeats).isEqualTo(1));
        assertThat(broadcaster.size()).isEqualTo(5);
    }

    @Test
    void endsEveryStreamWhenTheApplicationShutsDown() {
        RecordingSubscriber first = new RecordingSubscriber();
        RecordingSubscriber second = new RecordingSubscriber();
        broadcaster.subscribe("first", first);
        broadcaster.subscribe("second", second);

        RecordingSubscriber errored = new RecordingSubscriber();
        errored.closeFails = true;
        broadcaster.subscribe("errored", errored);

        assertThatCode(broadcaster::closeAll).doesNotThrowAnyException();

        assertThat(first.closed).isTrue();
        assertThat(second.closed).isTrue();
        assertThat(broadcaster.size()).isZero();
    }

    @Test
    void turnsStreamsAwayPastTheLimit() {
        for (int i = 0; i < LiveBroadcaster.MAX_SUBSCRIBERS; i++) {
            assertThat(broadcaster.subscribe("stream-" + i, new RecordingSubscriber()))
                    .isTrue();
        }

        assertThat(broadcaster.subscribe("one-too-many", new RecordingSubscriber()))
                .isFalse();
    }

    @Test
    void stopsCountingAStreamTheMomentItsPageSaysItClosedIt() {
        RecordingSubscriber stays = new RecordingSubscriber();
        RecordingSubscriber leaves = new RecordingSubscriber();
        broadcaster.subscribe("stays", stays);
        broadcaster.subscribe("leaves", leaves);

        broadcaster.close("leaves");

        assertThat(broadcaster.size()).isEqualTo(1);
        assertThat(leaves.closed).isTrue();
        broadcaster.broadcast(updated("GUID_1"));
        assertThat(stays.received).containsExactly("1:GUID_1");
        assertThat(leaves.received).isEmpty();
    }

    @Test
    void ignoresAGoodbyeForAStreamItDoesNotHave() {
        broadcaster.subscribe("stays", new RecordingSubscriber());

        assertThatCode(() -> broadcaster.close("never-opened")).doesNotThrowAnyException();

        assertThat(broadcaster.size()).isEqualTo(1);
    }

    @Test
    void countsAPageOnceWhenItReconnectsBeforeItsCutStreamIsNoticed() {
        RecordingSubscriber cut = new RecordingSubscriber();
        RecordingSubscriber back = new RecordingSubscriber();
        broadcaster.subscribe("page", cut);

        broadcaster.subscribe("page", back);

        assertThat(broadcaster.size()).isEqualTo(1);
        assertThat(cut.closed).isTrue();
        broadcaster.broadcast(updated("GUID_1"));
        assertThat(back.received).containsExactly("1:GUID_1");
        assertThat(cut.received).isEmpty();
    }

    @Test
    void keepsTheNewStreamWhenTheOneItReplacedFinishesEnding() {
        RecordingSubscriber cut = new RecordingSubscriber();
        RecordingSubscriber back = new RecordingSubscriber();
        broadcaster.subscribe("page", cut);
        broadcaster.subscribe("page", back);

        // What the replaced stream's completion callback does, a moment later.
        broadcaster.unsubscribe("page", cut);

        assertThat(broadcaster.size()).isEqualTo(1);
        broadcaster.heartbeat();
        assertThat(back.heartbeats).isEqualTo(1);
    }

    @Test
    void letsAPageReconnectEvenWhenTheServerIsFull() {
        for (int i = 0; i < LiveBroadcaster.MAX_SUBSCRIBERS; i++) {
            broadcaster.subscribe("stream-" + i, new RecordingSubscriber());
        }

        assertThat(broadcaster.subscribe("stream-7", new RecordingSubscriber())).isTrue();
        assertThat(broadcaster.size()).isEqualTo(LiveBroadcaster.MAX_SUBSCRIBERS);
    }

    @Test
    void knowsWhenOneAddressHoldsAsManyStreamsAsItMay() {
        for (int i = 0; i < LiveBroadcaster.MAX_PER_CLIENT; i++) {
            broadcaster.subscribe("stream-" + i, new RecordingSubscriber("203.0.113.7"));
        }
        broadcaster.subscribe("somebody-else", new RecordingSubscriber("203.0.113.8"));

        assertThat(broadcaster.atItsLimit("203.0.113.7", "one-more")).isTrue();
        // Its own page coming back takes the place of the stream it had.
        assertThat(broadcaster.atItsLimit("203.0.113.7", "stream-3")).isFalse();
        assertThat(broadcaster.atItsLimit("203.0.113.8", "one-more")).isFalse();

        broadcaster.close("stream-0");
        assertThat(broadcaster.atItsLimit("203.0.113.7", "one-more")).isFalse();
    }

    private static IncidentUpdatedMessage updated(String id) {
        return new IncidentUpdatedMessage("incident-updated", id);
    }

    static final class RecordingSubscriber implements LiveBroadcaster.Subscriber {

        final List<String> received = new ArrayList<>();
        int heartbeats;
        boolean broken;
        boolean closeFails;
        boolean closed;
        private final @Nullable String client;

        RecordingSubscriber() {
            this(null);
        }

        RecordingSubscriber(@Nullable String client) {
            this.client = client;
        }

        @Override
        public @Nullable String client() {
            return client;
        }

        @Override
        public void send(long id, LiveMessage message) throws IOException {
            if (broken) {
                throw new IOException("Broken pipe");
            }
            received.add(id + ":" + ((IncidentUpdatedMessage) message).id());
        }

        @Override
        public void heartbeat() throws IOException {
            if (broken) {
                throw new IOException("Broken pipe");
            }
            heartbeats++;
        }

        @Override
        public void close() {
            if (closeFails) {
                throw new IllegalStateException("The async context has already errored");
            }
            closed = true;
        }
    }
}
