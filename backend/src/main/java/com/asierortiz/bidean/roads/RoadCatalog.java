package com.asierortiz.bidean.roads;

import com.asierortiz.bidean.cameras.CamerasByRoad;
import com.asierortiz.bidean.cameras.RoadCameras;
import com.asierortiz.bidean.history.HistoryByRoad;
import com.asierortiz.bidean.history.RoadHistorySummary;
import com.asierortiz.bidean.incidents.IncidentsByRoad;
import com.asierortiz.bidean.incidents.RoadIncidents;
import com.asierortiz.bidean.shared.RoadCode;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.TreeSet;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Service;

/** Every road with an incident, live or past, or a camera, merged from what each module knows about it. */
@Service
class RoadCatalog {

    private final IncidentsByRoad incidents;
    private final CamerasByRoad cameras;
    private final HistoryByRoad history;

    RoadCatalog(IncidentsByRoad incidents, CamerasByRoad cameras, HistoryByRoad history) {
        this.incidents = incidents;
        this.cameras = cameras;
        this.history = history;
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
                history == null ? 0 : history.incidents());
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
