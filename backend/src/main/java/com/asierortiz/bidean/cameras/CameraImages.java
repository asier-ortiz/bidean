package com.asierortiz.bidean.cameras;

import com.asierortiz.bidean.shared.OutboundTls;
import java.net.URI;
import java.time.Duration;
import org.springframework.boot.http.client.ClientHttpRequestFactoryBuilder;
import org.springframework.boot.http.client.HttpClientSettings;
import org.springframework.boot.http.client.HttpRedirects;
import org.springframework.boot.ssl.SslBundles;
import org.springframework.cache.annotation.Cacheable;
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
 * arbitrary addresses. Snapshots are cached for a minute (see {@code spring.cache.caffeine.spec}).
 */
@Service
class CameraImages {

    /** Snapshots are 20–300 KB; anything far larger is not a camera image. */
    static final int MAX_BYTES = 2 * 1024 * 1024;

    private final CameraRepository cameras;
    private final RestClient http;

    CameraImages(CameraRepository cameras, RestClient.Builder builder, SslBundles sslBundles) {
        this.cameras = cameras;
        HttpClientSettings settings = HttpClientSettings.ofSslBundle(sslBundles.getBundle(OutboundTls.BUNDLE))
                .withTimeouts(Duration.ofSeconds(5), Duration.ofSeconds(8))
                .withRedirects(HttpRedirects.FOLLOW);
        this.http = builder.requestFactory(ClientHttpRequestFactoryBuilder.jdk().build(settings))
                .defaultHeader("User-Agent", "Bidean")
                .build();
    }

    @Cacheable("camera-images")
    public CameraImage latest(String cameraId) {
        Camera camera = cameras.findById(cameraId)
                .orElseThrow(() -> problem(HttpStatus.NOT_FOUND, "Camera not found", "No camera with id " + cameraId));
        if (camera.imageUrl() == null) {
            throw problem(HttpStatus.NOT_FOUND, "No image", "Camera " + cameraId + " publishes no image");
        }
        try {
            ResponseEntity<byte[]> response =
                    http.get().uri(URI.create(camera.imageUrl())).retrieve().toEntity(byte[].class);
            byte[] body = response.getBody();
            MediaType type = response.getHeaders().getContentType();
            if (body == null
                    || body.length == 0
                    || body.length > MAX_BYTES
                    || type == null
                    || !"image".equals(type.getType())) {
                throw unavailable(cameraId);
            }
            return new CameraImage(body, type);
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

    record CameraImage(byte[] bytes, MediaType type) {}
}
