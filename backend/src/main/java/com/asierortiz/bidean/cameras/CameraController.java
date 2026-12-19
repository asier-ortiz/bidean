package com.asierortiz.bidean.cameras;

import com.asierortiz.bidean.cameras.CameraImages.CameraImage;
import com.asierortiz.bidean.shared.BoundingBox;
import com.asierortiz.bidean.shared.GeoJson.Feature;
import com.asierortiz.bidean.shared.GeoJson.FeatureCollection;
import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.towns.Province;
import com.asierortiz.bidean.towns.TownAreas;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Duration;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.MultiPolygon;
import org.locationtech.jts.geom.prep.PreparedGeometry;
import org.locationtech.jts.geom.prep.PreparedGeometryFactory;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.ErrorResponseException;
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
    private final TownAreas towns;

    CameraController(CameraRepository cameras, CameraImages images, TownAreas towns) {
        this.cameras = cameras;
        this.images = images;
        this.towns = towns;
    }

    @GetMapping(version = "v1")
    @Operation(
            summary = "Cameras on a road, in a viewport, in a town or in a province",
            description = "Ordered by road and kilometre. Filters combine.")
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
                    @Nullable BoundingBox bbox,
            @RequestParam(required = false)
                    @Parameter(description = "A town's slug, e.g. bilbao: the cameras within its limits")
                    @Nullable String town,
            @RequestParam(required = false)
                    @Parameter(description = "A province's slug, e.g. bizkaia: the cameras within its limits")
                    @Nullable String province) {
        MultiPolygon within = town != null ? area(town) : province != null ? provinceArea(province) : null;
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
        if (within != null) {
            PreparedGeometry ground = PreparedGeometryFactory.prepare(within);
            found = found.stream()
                    .filter(camera -> camera.location() != null && ground.covers(camera.location()))
                    .sorted(BY_ROAD_AND_KM)
                    .toList();
        }
        return FeatureCollection.of(found.stream()
                .map(camera -> Feature.of(camera.id(), camera.location(), CameraProperties.of(camera)))
                .toList());
    }

    /** As the other filters order them; cameras on no road, or at no kilometre, last. */
    private static final Comparator<Camera> BY_ROAD_AND_KM = Comparator.comparing(
                    (Camera camera) ->
                            camera.road() == null ? null : camera.road().value(),
                    Comparator.nullsLast(Comparator.naturalOrder()))
            .thenComparing(Camera::km, Comparator.nullsLast(Comparator.naturalOrder()));

    private MultiPolygon provinceArea(String province) {
        return Province.find(province).flatMap(towns::area).orElseThrow(() -> {
            ProblemDetail problem =
                    ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "No province goes by " + province);
            problem.setTitle("Province not found");
            return new ErrorResponseException(HttpStatus.NOT_FOUND, problem, null);
        });
    }

    private MultiPolygon area(String town) {
        return towns.find(town).flatMap(found -> towns.area(found.slug())).orElseThrow(() -> {
            ProblemDetail problem =
                    ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "No municipality goes by " + town);
            problem.setTitle("Town not found");
            return new ErrorResponseException(HttpStatus.NOT_FOUND, problem, null);
        });
    }

    @GetMapping(path = "/{id}/image", version = "v1")
    @Operation(
            summary = "The camera's latest snapshot",
            description = "Proxied from the publisher and kept until the camera publishes its next snapshot,"
                    + " ten minutes at most. A client may add any query string, such as the snapshot's time,"
                    + " to tell snapshots apart in its own cache.")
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
