package com.asierortiz.bidean.roads;

import com.asierortiz.bidean.cameras.CamerasByRoad;
import com.asierortiz.bidean.cameras.RoadCameras;
import com.asierortiz.bidean.courses.RoadCourses;
import com.asierortiz.bidean.history.HistoryByRoad;
import com.asierortiz.bidean.history.KilometreIndex;
import com.asierortiz.bidean.history.RoadHistorySummary;
import com.asierortiz.bidean.incidents.IncidentsByRoad;
import com.asierortiz.bidean.incidents.RoadIncidents;
import com.asierortiz.bidean.roads.RoadDetail.TraceSource;
import com.asierortiz.bidean.shared.BoundingBox;
import com.asierortiz.bidean.shared.GeoJson.MultiLineStringGeometry;
import com.asierortiz.bidean.shared.RoadCode;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeSet;
import java.util.function.Function;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Envelope;
import org.springframework.stereotype.Service;

/** Every road with an incident, live or past, or a camera, merged from what each module knows about it. */
@Service
class RoadCatalog {

    private final IncidentsByRoad incidents;
    private final CamerasByRoad cameras;
    private final HistoryByRoad history;
    private final KilometreIndex kilometres;
    private final RoadCourses courses;

    /** Around a road's extent, in degrees (about 500 m): a road with a single known point is still a rectangle. */
    static final double MARGIN = 0.005;

    RoadCatalog(
            IncidentsByRoad incidents,
            CamerasByRoad cameras,
            HistoryByRoad history,
            KilometreIndex kilometres,
            RoadCourses courses) {
        this.incidents = incidents;
        this.cameras = cameras;
        this.history = history;
        this.kilometres = kilometres;
        this.courses = courses;
    }

    /** In natural order: A-1, A-8, A-15, AP-1… */
    List<Road> all() {
        Map<RoadCode, RoadIncidents> incidentsByRoad =
                incidents.summarize().stream().collect(Collectors.toMap(RoadIncidents::road, Function.identity()));
        Map<RoadCode, RoadCameras> camerasByRoad =
                cameras.summarize().stream().collect(Collectors.toMap(RoadCameras::road, Function.identity()));

        Map<RoadCode, RoadHistorySummary> historyByRoad =
                history.summarize().stream().collect(Collectors.toMap(RoadHistorySummary::road, Function.identity()));

        TreeSet<RoadCode> codes = new TreeSet<>(incidentsByRoad.keySet());
        codes.addAll(camerasByRoad.keySet());
        codes.addAll(historyByRoad.keySet());
        return codes.stream()
                .map(code -> merge(code, incidentsByRoad.get(code), camerasByRoad.get(code), historyByRoad.get(code)))
                .toList();
    }

    Optional<Road> find(RoadCode code) {
        return all().stream().filter(road -> road.code().equals(code.value())).findFirst();
    }

    /**
     * A road with where it is: around its course, kilometre points and cameras, so a road with nothing on
     * it now can be framed; and drawn along its course, or else through its kilometre points.
     */
    Optional<RoadDetail> detail(RoadCode code) {
        return find(code).map(road -> {
            var course = courses.course(code);
            if (course.isPresent()) {
                return RoadDetail.of(
                        road, bounds(code), MultiLineStringGeometry.from(course.get()), TraceSource.OPENSTREETMAP);
            }
            var outline = kilometres.outline(code);
            return RoadDetail.of(
                    road,
                    bounds(code),
                    MultiLineStringGeometry.from(outline.orElse(null)),
                    outline.isPresent() ? TraceSource.KILOMETRE_POINTS : null);
        });
    }

    /** Where every road's known kilometre points are, road by road. */
    List<RoadKilometres> kilometres() {
        return RoadKilometres.group(kilometres.points());
    }

    private @Nullable BoundingBox bounds(RoadCode code) {
        Envelope extent = new Envelope();
        Stream.of(
                        courses.course(code).map(course -> course.getEnvelopeInternal()),
                        kilometres.extent(code),
                        cameras.extent(code))
                .flatMap(Optional::stream)
                .forEach(extent::expandToInclude);
        if (extent.isNull()) {
            return null;
        }
        extent.expandBy(MARGIN);
        return new BoundingBox(
                round(extent.getMinX()), round(extent.getMinY()), round(extent.getMaxX()), round(extent.getMaxY()));
    }

    /** To a tenth of a metre or so: more digits would only be the noise of the arithmetic. */
    private static double round(double degrees) {
        return Math.round(degrees * 1e6) / 1e6;
    }

    private static Road merge(
            RoadCode code,
            @Nullable RoadIncidents incidents,
            @Nullable RoadCameras cameras,
            @Nullable RoadHistorySummary history) {
        return Road.of(
                code,
                min(
                        min(incidents == null ? null : incidents.kmMin(), cameras == null ? null : cameras.kmMin()),
                        history == null ? null : history.kmMin()),
                max(
                        max(incidents == null ? null : incidents.kmMax(), cameras == null ? null : cameras.kmMax()),
                        history == null ? null : history.kmMax()),
                incidents == null ? 0 : incidents.active(),
                incidents == null ? 0 : incidents.upcoming(),
                cameras == null ? 0 : cameras.cameras(),
                history == null ? 0 : history.incidents(),
                history == null ? List.of() : history.towns());
    }

    private static @Nullable Double min(@Nullable Double a, @Nullable Double b) {
        if (a == null || b == null) {
            return a == null ? b : a;
        }
        return Math.min(a, b);
    }

    private static @Nullable Double max(@Nullable Double a, @Nullable Double b) {
        if (a == null || b == null) {
            return a == null ? b : a;
        }
        return Math.max(a, b);
    }
}
