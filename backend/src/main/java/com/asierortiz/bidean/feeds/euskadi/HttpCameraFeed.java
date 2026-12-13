package com.asierortiz.bidean.feeds.euskadi;

import com.asierortiz.bidean.feeds.CameraFeed;
import com.asierortiz.bidean.feeds.FeedCamera;
import com.asierortiz.bidean.feeds.FeedPosition;
import com.asierortiz.bidean.feeds.FeedUnavailableException;
import com.asierortiz.bidean.feeds.euskadi.EuskadiTrafficClient.CameraItem;
import com.asierortiz.bidean.feeds.euskadi.EuskadiTrafficClient.CameraPage;
import com.asierortiz.bidean.feeds.status.FeedName;
import com.asierortiz.bidean.feeds.status.FeedStatusRecorder;
import com.asierortiz.bidean.shared.KilometrePoint;
import com.asierortiz.bidean.shared.RoadCode;
import java.net.URI;
import java.util.ArrayList;
import java.util.List;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClientException;

@Component
class HttpCameraFeed implements CameraFeed {

    private final EuskadiDownloader downloader;
    private final FeedStatusRecorder status;

    HttpCameraFeed(EuskadiDownloader downloader, FeedStatusRecorder status) {
        this.downloader = downloader;
        this.status = status;
    }

    @Override
    public List<FeedCamera> fetchAll() {
        try {
            List<FeedCamera> cameras = new ArrayList<>();
            int totalPages = 1;
            for (int page = 1; page <= totalPages; page++) {
                CameraPage result = downloader.cameras(page);
                totalPages = result.totalPages();
                result.cameras().stream().map(HttpCameraFeed::toCamera).forEach(cameras::add);
            }
            status.succeeded(FeedName.EUSKADI_CAMERAS, null);
            return cameras;
        } catch (RestClientException e) {
            status.failed(FeedName.EUSKADI_CAMERAS, e);
            throw new FeedUnavailableException("Open Data Euskadi cameras unavailable", e);
        }
    }

    static FeedCamera toCamera(CameraItem item) {
        String name = item.cameraName() == null || item.cameraName().isBlank()
                ? "Camera " + item.cameraId()
                : item.cameraName().strip();
        return new FeedCamera(
                item.sourceId() + ":" + item.cameraId(),
                item.sourceId(),
                name,
                RoadCode.parse(item.road()).orElse(null),
                KilometrePoint.parse(item.kilometer()).orElse(null),
                blankToNull(item.address()),
                imageUrl(item.urlImage()),
                position(item.latitude(), item.longitude()));
    }

    /**
     * Most publishers give WGS 84 degrees; Bizkaia puts UTM 30N metres in the same fields, northing
     * in "latitude". Anything that is not a valid latitude is therefore a projected position.
     */
    static @Nullable FeedPosition position(@Nullable String latitude, @Nullable String longitude) {
        try {
            double y = Double.parseDouble(String.valueOf(latitude));
            double x = Double.parseDouble(String.valueOf(longitude));
            if (x == 0 && y == 0) {
                return null;
            }
            return Math.abs(y) <= 90 && Math.abs(x) <= 180
                    ? new FeedPosition(x, y, FeedPosition.WGS84)
                    : new FeedPosition(x, y, FeedPosition.ETRS89_UTM_30N);
        } catch (NumberFormatException e) {
            return null;
        }
    }

    /** Relative paths (Donostia) have no known host, so only absolute http(s) URLs are kept. */
    static @Nullable URI imageUrl(@Nullable String raw) {
        if (raw == null || !(raw.startsWith("http://") || raw.startsWith("https://"))) {
            return null;
        }
        try {
            return URI.create(raw.strip());
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private static @Nullable String blankToNull(@Nullable String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
