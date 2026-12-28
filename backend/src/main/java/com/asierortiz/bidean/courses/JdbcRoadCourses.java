package com.asierortiz.bidean.courses;

import com.asierortiz.bidean.feeds.FeedPlace;
import com.asierortiz.bidean.shared.RoadCode;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.MultiLineString;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.PrecisionModel;
import org.locationtech.jts.io.ParseException;
import org.locationtech.jts.io.WKBReader;
import org.locationtech.jts.io.WKBWriter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Keeps the courses in PostGIS and serves them from memory. */
@Component
class JdbcRoadCourses implements RoadCourses {

    private static final Logger log = LoggerFactory.getLogger(JdbcRoadCourses.class);

    private final JdbcClient jdbc;
    private final AtomicReference<Map<RoadCode, RoadCourse>> courses = new AtomicReference<>(Map.of());
    private final AtomicReference<Map<RoadCode, RoadEnds>> ends = new AtomicReference<>(Map.of());
    private final AtomicReference<Places> places = new AtomicReference<>(new Places(List.of()));

    JdbcRoadCourses(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public Optional<MultiLineString> course(RoadCode road) {
        return Optional.ofNullable(courses.get().get(road)).map(RoadCourse::course);
    }

    @Override
    public Optional<LineString> between(RoadCode road, Point from, Point to) {
        return Optional.ofNullable(courses.get().get(road)).flatMap(course -> course.between(from, to));
    }

    @Override
    public Optional<Point> onto(RoadCode road, Point point) {
        return Optional.ofNullable(courses.get().get(road)).flatMap(course -> course.onto(point));
    }

    @Override
    public Optional<RoadEnds> ends(RoadCode road) {
        return Optional.ofNullable(ends.get().get(road));
    }

    @Override
    public Optional<String> placeAt(Point point) {
        return Optional.ofNullable(places.get().nameAt(point.getCoordinate()));
    }

    @Override
    public List<FeedPlace> places() {
        return places.get().all();
    }

    /** Replaces every place with a new import's. */
    @Transactional
    void replacePlaces(List<FeedPlace> places) {
        jdbc.sql("DELETE FROM place").update();
        for (FeedPlace place : places) {
            jdbc.sql(
                            "INSERT INTO place (name, kind, location) VALUES (:name, :kind, ST_SetSRID(ST_MakePoint(:x, :y), 4326))")
                    .param("name", place.name())
                    .param("kind", place.kind().name())
                    .param("x", place.location().getX())
                    .param("y", place.location().getY())
                    .update();
        }
    }

    /** Replaces every course with a new import's. */
    @Transactional
    void replace(Map<RoadCode, MultiLineString> imported, Map<RoadCode, Integer> ways, Instant at) {
        jdbc.sql("DELETE FROM road_course").update();
        WKBWriter writer = new WKBWriter(2, false);
        imported.forEach((road, course) -> jdbc.sql("""
                        INSERT INTO road_course (road, course, ways, imported_at)
                        VALUES (:road, ST_SetSRID(ST_GeomFromWKB(:course), 4326), :ways, :at)
                        """)
                .param("road", road.value())
                .param("course", writer.write(course))
                .param("ways", ways.getOrDefault(road, 0))
                .param("at", OffsetDateTime.ofInstant(at, ZoneOffset.UTC))
                .update());
    }

    boolean hasPlaces() {
        return jdbc.sql("SELECT EXISTS (SELECT 1 FROM place)")
                .query(Boolean.class)
                .single();
    }

    /** When the courses were last imported; empty before the first import. */
    Optional<Instant> lastImport() {
        return jdbc.sql("SELECT max(imported_at) FROM road_course")
                .query(OffsetDateTime.class)
                .optional()
                .map(OffsetDateTime::toInstant);
    }

    void load() {
        WKBReader reader = new WKBReader(new GeometryFactory(new PrecisionModel(), 4326));
        Map<RoadCode, RoadCourse> loaded = new HashMap<>();
        jdbc.sql("SELECT road, ST_AsBinary(course) AS course FROM road_course").query(rs -> {
            try {
                if (reader.read(rs.getBytes("course")) instanceof MultiLineString course) {
                    loaded.put(new RoadCode(rs.getString("road")), RoadCourse.of(course));
                }
            } catch (ParseException e) {
                log.warn("Unreadable course of {}", rs.getString("road"), e);
            }
        });
        courses.set(Map.copyOf(loaded));

        GeometryFactory wgs84 = new GeometryFactory(new PrecisionModel(), 4326);
        Places places = new Places(jdbc.sql("SELECT name, kind, ST_X(location) AS x, ST_Y(location) AS y FROM place")
                .query((rs, row) -> new FeedPlace(
                        rs.getString("name"),
                        FeedPlace.Kind.valueOf(rs.getString("kind")),
                        wgs84.createPoint(new Coordinate(rs.getDouble("x"), rs.getDouble("y")))))
                .list());
        Map<RoadCode, RoadEnds> named = new HashMap<>();
        loaded.forEach((road, course) -> {
            Coordinate[] extremes = course.extremes();
            if (extremes.length == 2) {
                named.put(
                        road,
                        new RoadEnds(
                                new RoadEnds.End(wgs84.createPoint(extremes[0]), places.nameAt(extremes[0])),
                                new RoadEnds.End(wgs84.createPoint(extremes[1]), places.nameAt(extremes[1]))));
            }
        });
        ends.set(Map.copyOf(named));
        this.places.set(places);
        log.info("Road courses loaded: {} roads", loaded.size());
    }
}
