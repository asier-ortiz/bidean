package com.asierortiz.bidean.live;

import com.asierortiz.bidean.incidents.IncidentCleared;
import com.asierortiz.bidean.incidents.IncidentOpened;
import com.asierortiz.bidean.incidents.IncidentStarted;
import com.asierortiz.bidean.incidents.IncidentUpdated;
import com.asierortiz.bidean.incidents.PublicationApplied;
import com.asierortiz.bidean.live.LiveMessage.IncidentClearedMessage;
import com.asierortiz.bidean.live.LiveMessage.IncidentOpenedMessage;
import com.asierortiz.bidean.live.LiveMessage.IncidentUpdatedMessage;
import com.asierortiz.bidean.live.LiveMessage.PublicationMessage;
import org.springframework.modulith.events.ApplicationModuleListener;
import org.springframework.stereotype.Component;

/**
 * Passes the incidents module's events on to the open streams, once the ingestion that raised them has
 * committed and asynchronously, so a slow client never holds up the ingestion.
 */
@Component
class IncidentRelay {

    private final LiveBroadcaster broadcaster;

    IncidentRelay(LiveBroadcaster broadcaster) {
        this.broadcaster = broadcaster;
    }

    @ApplicationModuleListener
    void on(IncidentOpened event) {
        broadcaster.broadcast(IncidentOpenedMessage.of(event));
    }

    @ApplicationModuleListener
    void on(IncidentStarted event) {
        broadcaster.broadcast(IncidentOpenedMessage.of(event.incident()));
    }

    @ApplicationModuleListener
    void on(IncidentUpdated event) {
        broadcaster.broadcast(IncidentUpdatedMessage.of(event));
    }

    @ApplicationModuleListener
    void on(IncidentCleared event) {
        broadcaster.broadcast(IncidentClearedMessage.of(event));
    }

    @ApplicationModuleListener
    void on(PublicationApplied event) {
        broadcaster.broadcast(PublicationMessage.of(event));
    }
}
