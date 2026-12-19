package com.asierortiz.bidean.cameras;

import com.asierortiz.bidean.shared.OutboundTls;
import java.net.URI;
import java.time.Duration;
import java.time.Instant;
import java.util.Objects;
import java.util.Optional;
import org.jspecify.annotations.Nullable;
import org.springframework.boot.http.client.ClientHttpRequestFactoryBuilder;
import org.springframework.boot.http.client.HttpClientSettings;
import org.springframework.boot.http.client.HttpRedirects;
import org.springframework.boot.ssl.SslBundles;
import org.springframework.cache.Cache;
import org.springframework.cache.CacheManager;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/**
 * Fetches a camera's latest snapshot from its publisher. Only URLs stored from the official feed are
 * ever fetched, looked up by camera id: the endpoint cannot be used to make the server request
 * arbitrary addresses. Snapshots are cached for a minute (see {@code spring.cache.caffeine.spec}), by
 * camera and by the snapshot the camera is known to have: one newer than the cached image is fetched
 * as soon as {@link CameraSnapshots} learns of it.
 */
@Service
class CameraImages {

    /** Snapshots are 20–300 KB; anything far larger is not a camera image. */
    static final int MAX_BYTES = 2 * 1024 * 1024;

    static final String CACHE = "camera-images";

    private final CameraRepository cameras;
    private final Cache cache;
    private final RestClient http;

    CameraImages(CameraRepository cameras, CacheManager caches, RestClient.Builder builder, SslBundles sslBundles) {
        this.cameras = cameras;
        this.cache = Objects.requireNonNull(caches.getCache(CACHE), CACHE);
        HttpClientSettings settings = HttpClientSettings.ofSslBundle(sslBundles.getBundle(OutboundTls.BUNDLE))
                .withTimeouts(Duration.ofSeconds(5), Duration.ofSeconds(8))
                .withRedirects(HttpRedirects.FOLLOW);
        this.http = builder.requestFactory(ClientHttpRequestFactoryBuilder.jdk().build(settings))
                .defaultHeader("User-Agent", "Bidean")
                .build();
    }

    CameraImage latest(String cameraId) {
        Camera camera = cameras.findById(cameraId)
                .orElseThrow(() -> problem(HttpStatus.NOT_FOUND, "Camera not found", "No camera with id " + cameraId));
        if (camera.imageUrl() == null) {
            throw problem(HttpStatus.NOT_FOUND, "No image", "Camera " + cameraId + " publishes no image");
        }
        String key = cameraId + "@" + camera.imageAt();
        String imageUrl = camera.imageUrl();
        CameraImage image;
        try {
            // One download per snapshot, however many ask for it at once: the rest wait for the first
            // and get what it got. Without this, a burst of requests for an image not yet cached would
            // each go out to the publisher, whose server is not ours to load.
            image = cache.get(key, () -> fetch(imageUrl, cameraId));
        } catch (Cache.ValueRetrievalException e) {
            // A failed download is not kept: whoever waited tries in turn, one at a time.
            if (e.getCause() instanceof ErrorResponseException unavailable) {
                throw unavailable;
            }
            throw e;
        }
        if (image == null) {
            throw unavailable(cameraId);
        }
        if (image.at() != null) {
            // Asked for by the time the next check will have learnt.
            cache.put(cameraId + "@" + image.at(), image);
        }
        return image;
    }

    /** When the publisher's image at this address was last changed, from a HEAD request. */
    Optional<Instant> lastModified(String imageUrl) {
        try {
            long modified = http.head()
                    .uri(URI.create(imageUrl))
                    .retrieve()
                    .toBodilessEntity()
                    .getHeaders()
                    .getLastModified();
            return modified < 0 ? Optional.empty() : Optional.of(Instant.ofEpochMilli(modified));
        } catch (RestClientException | IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    private CameraImage fetch(String imageUrl, String cameraId) {
        try {
            ResponseEntity<byte[]> response =
                    http.get().uri(URI.create(imageUrl)).retrieve().toEntity(byte[].class);
            byte[] body = response.getBody();
            MediaType type = response.getHeaders().getContentType();
            if (body == null
                    || body.length == 0
                    || body.length > MAX_BYTES
                    || type == null
                    || !"image".equals(type.getType())) {
                throw unavailable(cameraId);
            }
            long modified = response.getHeaders().getLastModified();
            return new CameraImage(body, type, modified < 0 ? null : Instant.ofEpochMilli(modified));
        } catch (RestClientException e) {
            throw unavailable(cameraId);
        }
    }

    private static ErrorResponseException unavailable(String cameraId) {
        return problem(
                HttpStatus.BAD_GATEWAY,
                "Image unavailable",
                "The publisher of camera " + cameraId + " did not return an image");
    }

    private static ErrorResponseException problem(HttpStatus status, String title, String detail) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setTitle(title);
        return new ErrorResponseException(status, problem, null);
    }

    /** @param at when the publisher took it, if it says */
    record CameraImage(
            byte[] bytes, MediaType type, @Nullable Instant at) {}
}
