package com.asierortiz.bidean.feeds.status;

import com.asierortiz.bidean.feeds.OpenStreetMapImports;
import org.springframework.stereotype.Component;

/** Keeps how each import from OpenStreetMap went where the reads of the other feeds are kept. */
@Component
class OpenStreetMapImportStatus implements OpenStreetMapImports {

    private final FeedStatusRecorder status;

    OpenStreetMapImportStatus(FeedStatusRecorder status) {
        this.status = status;
    }

    @Override
    public void succeeded(Dataset which) {
        status.succeeded(feed(which), null);
    }

    @Override
    public void failed(Dataset which, Throwable error) {
        status.failed(feed(which), error);
    }

    @Override
    public void refused(Dataset which, String why) {
        status.failed(feed(which), why);
    }

    private static FeedName feed(Dataset which) {
        return switch (which) {
            case ROADS -> FeedName.OSM_ROADS;
            case TOWNS -> FeedName.OSM_TOWNS;
        };
    }
}
