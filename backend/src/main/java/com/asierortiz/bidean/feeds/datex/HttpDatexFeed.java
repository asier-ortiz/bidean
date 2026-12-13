package com.asierortiz.bidean.feeds.datex;

import com.asierortiz.bidean.feeds.DatexFeed;
import com.asierortiz.bidean.feeds.DatexSnapshot;
import com.asierortiz.bidean.feeds.FeedUnavailableException;
import com.asierortiz.bidean.feeds.status.FeedName;
import com.asierortiz.bidean.feeds.status.FeedStatusRecorder;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClientException;

@Component
class HttpDatexFeed implements DatexFeed {

    private final DatexDownloader downloader;
    private final DatexParser parser = new DatexParser();
    private final FeedStatusRecorder status;

    HttpDatexFeed(DatexDownloader downloader, FeedStatusRecorder status) {
        this.downloader = downloader;
        this.status = status;
    }

    @Override
    public DatexSnapshot fetch() {
        try {
            DatexSnapshot snapshot = parser.parse(downloader.download());
            status.succeeded(FeedName.DATEX_SITUATIONS, snapshot.publishedAt());
            return snapshot;
        } catch (RestClientException | IllegalArgumentException e) {
            status.failed(FeedName.DATEX_SITUATIONS, e);
            throw new FeedUnavailableException("DATEX feed unavailable", e);
        }
    }
}
