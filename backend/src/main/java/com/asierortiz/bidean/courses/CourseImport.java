package com.asierortiz.bidean.courses;

import com.asierortiz.bidean.feeds.FeedPlace;
import com.asierortiz.bidean.feeds.FeedRoadWay;
import com.asierortiz.bidean.feeds.FeedUnavailableException;
import com.asierortiz.bidean.feeds.OpenStreetMapImports;
import com.asierortiz.bidean.feeds.OpenStreetMapImports.Dataset;
import com.asierortiz.bidean.feeds.RoadCourseFeed;
import com.asierortiz.bidean.shared.RoadCode;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.MultiLineString;
import org.locationtech.jts.geom.PrecisionModel;
import org.locationtech.jts.operation.linemerge.LineMerger;
import org.locationtech.jts.simplify.DouglasPeuckerSimplifier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Imports the roads' courses from OpenStreetMap: at startup when there are none yet, and a month after
 * the last import, checked every night. A failed import keeps the courses there were, and says so
 * where the feeds' health is shown. The places come with them, and alone at the first startup of a
 * version that asks for more kinds of them than the last import brought, and each night after that
 * while a kind is still missing.
 */
@Component
class CourseImport {

    private static final Logger log = LoggerFactory.getLogger(CourseImport.class);

    /** About two metres here: invisible at any zoom, and a fraction of the points. */
    static final double SIMPLIFY_DEGREES = 0.00002;

    private static final GeometryFactory WGS84 = new GeometryFactory(new PrecisionModel(), 4326);

    private final RoadCourseFeed feed;
    private final JdbcRoadCourses courses;
    private final OpenStreetMapImports outcomes;
    private final Duration refreshAfter;
    private final boolean importOnStartup;
    private final Clock clock;

    CourseImport(
            RoadCourseFeed feed,
            JdbcRoadCourses courses,
            OpenStreetMapImports outcomes,
            @Value("${bidean.courses.refresh-after:30d}") Duration refreshAfter,
            @Value("${bidean.courses.import-on-startup:true}") boolean importOnStartup,
            Clock clock) {
        this.feed = feed;
        this.courses = courses;
        this.outcomes = outcomes;
        this.refreshAfter = refreshAfter;
        this.importOnStartup = importOnStartup;
        this.clock = clock;
    }

    @EventListener(ApplicationReadyEvent.class)
    void loadAndImportIfNone() {
        courses.load();
        if (!importOnStartup) {
            return;
        }
        // Also when an older import brought no places, which name the roads' ends.
        if (courses.lastImport().isEmpty() || !courses.hasPlaces()) {
            Thread.ofVirtual().name("course-import").start(this::importSafely);
        } else if (!courses.hasEverySortOfPlace()) {
            // An import from before the districts were asked for, or the hospitals and the like: the
            // places alone are read again, and the roads keep their month.
            Thread.ofVirtual().name("place-import").start(this::importPlaces);
        }
    }

    /** The places alone, as OpenStreetMap has them now; a failed or empty answer keeps the ones there were. */
    void importPlaces() {
        List<FeedPlace> places = places();
        if (!places.isEmpty()) {
            courses.replacePlaces(places);
            courses.load();
            log.info("Places imported from OpenStreetMap: {}", places.size());
        }
    }

    @Scheduled(cron = "${bidean.courses.check-cron:0 30 4 * * *}", zone = "Europe/Madrid")
    void importWhenDue() {
        Instant now = clock.instant();
        boolean due = courses.lastImport()
                .map(last -> last.plus(refreshAfter).isBefore(now))
                .orElse(true);
        if (due) {
            importSafely();
        } else if (!courses.hasEverySortOfPlace()) {
            // A start at which OpenStreetMap did not answer left a sort of place missing: asked for
            // again each night until it is there, and not a month later with the roads.
            importPlaces();
        }
    }

    /** @return how many roads have a course after the import */
    int importNow() {
        List<FeedRoadWay> ways;
        try {
            ways = feed.ways();
        } catch (FeedUnavailableException e) {
            outcomes.failed(Dataset.ROADS, e);
            throw e;
        }
        if (ways.isEmpty()) {
            log.warn("OpenStreetMap returned no roads; the courses are kept as they were");
            outcomes.refused(Dataset.ROADS, "OpenStreetMap returned no roads");
            return 0;
        }
        Map<RoadCode, List<FeedRoadWay>> byRoad = ways.stream().collect(Collectors.groupingBy(FeedRoadWay::road));
        Map<RoadCode, MultiLineString> merged = new HashMap<>();
        Map<RoadCode, Integer> counts = new HashMap<>();
        byRoad.forEach((road, roadWays) -> {
            merged.put(road, merge(roadWays));
            counts.put(road, roadWays.size());
        });
        // The places that name the roads' ends; a failed or empty answer keeps the ones there were.
        List<FeedPlace> places = places();
        courses.replace(merged, counts, clock.instant());
        if (!places.isEmpty()) {
            courses.replacePlaces(places);
        }
        courses.load();
        outcomes.succeeded(Dataset.ROADS);
        log.info(
                "Road courses imported from OpenStreetMap: {} roads from {} ways, {} places",
                merged.size(),
                ways.size(),
                places.size());
        return merged.size();
    }

    private List<FeedPlace> places() {
        try {
            return feed.places();
        } catch (FeedUnavailableException e) {
            log.warn("Places not imported from OpenStreetMap; the ones there were are kept", e);
            return List.of();
        }
    }

    private void importSafely() {
        try {
            importNow();
        } catch (FeedUnavailableException e) {
            log.warn("Road courses not imported; tried again tonight", e);
        }
    }

    /** A road's ways, joined end to end where only two meet, each simplified. */
    static MultiLineString merge(List<FeedRoadWay> ways) {
        LineMerger merger = new LineMerger();
        ways.forEach(way -> merger.add(way.line()));
        @SuppressWarnings("unchecked")
        List<LineString> lines = ((java.util.Collection<LineString>) merger.getMergedLineStrings())
                .stream()
                        .map(line -> (LineString) DouglasPeuckerSimplifier.simplify(line, SIMPLIFY_DEGREES))
                        .filter(line -> !line.isEmpty() && line.getNumPoints() >= 2)
                        .toList();
        return WGS84.createMultiLineString(lines.toArray(LineString[]::new));
    }
}
