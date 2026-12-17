package com.asierortiz.bidean.cameras;

import com.asierortiz.bidean.cameras.CameraImages.CameraImage;
import com.asierortiz.bidean.shared.BoundingBox;
import com.asierortiz.bidean.shared.GeoJson.Feature;
import com.asierortiz.bidean.shared.GeoJson.FeatureCollection;
import com.asierortiz.bidean.shared.RoadCode;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Duration;
import java.time.Instant;
import java.util.List;
import org.jspecify.annotations.Nullable;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/{version}/cameras")
@Tag(name = "Cameras", description = "Road traffic cameras of the Basque publishers")
class CameraController {

    private final CameraRepository cameras;
    private final CameraImages images;

    CameraController(CameraRepository cameras, CameraImages images) {
        this.cameras = cameras;
        this.images = images;
    }

    @GetMapping(version = "v1")
    @Operation(summary = "Cameras on a road or in a viewport", description = "Ordered by road and kilometre.")
    FeatureCollection<CameraProperties> cameras(
            @RequestParam(required = false)
                    @Parameter(
                            description = "Road code, any spelling: A-1, ap-68, N-I",
                            schema = @Schema(type = "string", example = "BI-637"))
                    @Nullable RoadCode road,
            @RequestParam(required = false)
                    @Parameter(
                            description = "Viewport: minLon,minLat,maxLon,maxLat (WGS 84)",
                            schema = @Schema(type = "string", example = "-3.05,43.20,-2.85,43.35"))
                    @Nullable BoundingBox bbox) {
        List<Camera> found = road != null
                ? cameras.findByRoadOrderByKmAsc(road)
                : bbox != null
                        ? cameras.findWithin(bbox.minLon(), bbox.minLat(), bbox.maxLon(), bbox.maxLat())
                        : cameras.findAll();
        if (road != null && bbox != null) {
            found = found.stream()
                    .filter(camera -> camera.location() != null
                            && bbox.envelope().contains(camera.location().getCoordinate()))
                    .toList();
        }
        return FeatureCollection.of(found.stream()
                .map(camera -> Feature.of(camera.id(), camera.location(), CameraProperties.of(camera)))
                .toList());
    }

    @GetMapping(path = "/{id}/image", version = "v1")
    @Operation(
            summary = "The camera's latest snapshot",
            description = "Proxied from the publisher, cached for a minute. A client may add any query string,"
                    + " such as the snapshot's time, to tell snapshots apart in its own cache.")
    @ApiResponse(responseCode = "200", content = @Content(mediaType = "image/jpeg"))
    ResponseEntity<byte[]> cameraImage(@PathVariable String id) {
        CameraImage image = images.latest(id);
        var response = ResponseEntity.ok()
                .contentType(image.type())
                .cacheControl(CacheControl.maxAge(Duration.ofSeconds(60)).cachePublic());
        if (image.at() != null) {
            response.lastModified(image.at());
        }
        return response.body(image.bytes());
    }

    /**
     * @param sourceId the publisher, see Open Data Euskadi's {@code /sources}
     * @param imageAt when the latest snapshot was taken, as its publisher says; null until known. One
     *     over a day old means the camera has stopped publishing.
     */
    record CameraProperties(
            String name,
            @Nullable String road,
            @Nullable Double km,
            @Nullable String address,
            String sourceId,
            Instant updatedAt,
            @Nullable Instant imageAt) {

        static CameraProperties of(Camera camera) {
            return new CameraProperties(
                    camera.name(),
                    camera.road() == null ? null : camera.road().value(),
                    camera.km(),
                    camera.address(),
                    camera.sourceId(),
                    camera.updatedAt(),
                    camera.imageAt());
        }
    }
}
