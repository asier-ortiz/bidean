package com.asierortiz.bidean.roads;

import com.asierortiz.bidean.courses.RoadCourses;
import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.towns.Province;
import com.asierortiz.bidean.towns.TownAreas;
import java.util.List;
import java.util.Optional;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Envelope;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.MultiLineString;
import org.locationtech.jts.geom.MultiPolygon;
import org.locationtech.jts.geom.prep.PreparedGeometry;
import org.locationtech.jts.geom.prep.PreparedGeometryFactory;
import org.springframework.cache.annotation.Cacheable;
import org.springframework.stereotype.Component;

/** Which roads run through each town, and each province: those whose course crosses its ground. */
@Component
class TownRoads {

    /**
     * Less of a road than this inside a town does not make it one of the town's: a road that follows
     * the limit, or clips a corner of it, is its neighbour's.
     */
    static final double ENOUGH_METRES = 200;

    private static final double METRES_PER_DEGREE = 111_320;

    private final TownAreas towns;
    private final RoadCourses courses;

    TownRoads(TownAreas towns, RoadCourses courses) {
        this.towns = towns;
        this.courses = courses;
    }

    /**
     * Of the roads given, those that run through the town; empty for a slug that is not a town's. Kept
     * for a minute: the courses and the limits change once a month, and crossing every course with a
     * town's ground on each visit would be work for nothing.
     */
    @Cacheable("town-roads")
    public Optional<List<RoadCode>> through(String town, List<RoadCode> roads) {
        return towns.area(town)
                .map(area -> roads.stream()
                        .filter(road -> courses.course(road)
                                .map(course -> metresWithin(course, area) >= ENOUGH_METRES)
                                .orElse(false))
                        .toList());
    }

    /**
     * Of the roads given, those that run through the province; empty while none of its municipalities
     * is known. A province's ground is large and its limit long: a course that lies whole within it, as
     * most of its own roads do, is told without cutting one with the other.
     */
    @Cacheable("town-roads")
    public Optional<List<RoadCode>> through(Province province, List<RoadCode> roads) {
        return towns.area(province).map(area -> {
            PreparedGeometry ground = PreparedGeometryFactory.prepare(area);
            return roads.stream()
                    .filter(road -> courses.course(road)
                            .map(course -> ground.intersects(course)
                                    && (ground.covers(course) || metresWithin(course, area) >= ENOUGH_METRES))
                            .orElse(false))
                    .toList();
        });
    }

    /** How much of a course lies within an area, in metres. */
    static double metresWithin(MultiLineString course, MultiPolygon area) {
        Envelope extent = area.getEnvelopeInternal();
        if (!extent.intersects(course.getEnvelopeInternal())) {
            return 0;
        }
        Geometry inside = course.intersection(area);
        double metres = 0;
        for (int i = 0; i < inside.getNumGeometries(); i++) {
            Coordinate[] points = inside.getGeometryN(i).getCoordinates();
            for (int p = 1; p < points.length; p++) {
                metres += metres(points[p - 1], points[p]);
            }
        }
        return metres;
    }

    /** Flat-earth distance, exact enough over the few kilometres of a town. */
    private static double metres(Coordinate a, Coordinate b) {
        double dy = (b.y - a.y) * METRES_PER_DEGREE;
        double dx = (b.x - a.x) * METRES_PER_DEGREE * Math.cos(Math.toRadians((a.y + b.y) / 2));
        return Math.hypot(dx, dy);
    }
}
