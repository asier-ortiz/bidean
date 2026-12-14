package com.asierortiz.bidean.live;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;

import com.asierortiz.bidean.live.LiveMessage.IncidentUpdatedMessage;
import io.micrometer.core.instrument.simple.SimpleMeterRegistry;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.Test;

class LiveBroadcasterTests {

    final LiveBroadcaster broadcaster = new LiveBroadcaster(new SimpleMeterRegistry());

    @Test
    void sendsEveryMessageToEveryStreamWithIncreasingIds() {
        RecordingSubscriber first = new RecordingSubscriber();
        RecordingSubscriber second = new RecordingSubscriber();
        broadcaster.subscribe(first);
        broadcaster.subscribe(second);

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
        broadcaster.subscribe(healthy);
        broadcaster.subscribe(gone);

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
            broadcaster.subscribe(healthy.getLast());
        }
        RecordingSubscriber errored = new RecordingSubscriber();
        errored.broken = true;
        errored.closeFails = true;
        broadcaster.subscribe(errored);

        assertThatCode(broadcaster::heartbeat).doesNotThrowAnyException();

        assertThat(healthy)
                .allSatisfy(subscriber -> assertThat(subscriber.heartbeats).isEqualTo(1));
        assertThat(broadcaster.size()).isEqualTo(5);
    }

    @Test
    void endsEveryStreamWhenTheApplicationShutsDown() {
        RecordingSubscriber first = new RecordingSubscriber();
        RecordingSubscriber second = new RecordingSubscriber();
        broadcaster.subscribe(first);
        broadcaster.subscribe(second);

        RecordingSubscriber errored = new RecordingSubscriber();
        errored.closeFails = true;
        broadcaster.subscribe(errored);

        assertThatCode(broadcaster::closeAll).doesNotThrowAnyException();

        assertThat(first.closed).isTrue();
        assertThat(second.closed).isTrue();
        assertThat(broadcaster.size()).isZero();
    }

    @Test
    void turnsStreamsAwayPastTheLimit() {
        for (int i = 0; i < LiveBroadcaster.MAX_SUBSCRIBERS; i++) {
            assertThat(broadcaster.subscribe(new RecordingSubscriber())).isTrue();
        }

        assertThat(broadcaster.subscribe(new RecordingSubscriber())).isFalse();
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
