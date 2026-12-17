package com.asierortiz.bidean.cameras;

import com.asierortiz.bidean.courses.RoadCourses;
import com.asierortiz.bidean.feeds.CameraFeed;
import com.asierortiz.bidean.feeds.FeedCamera;
import com.asierortiz.bidean.feeds.FeedPosition;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.PrecisionModel;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Replaces the stored cameras with the published list. Positions are inserted in whatever system the
 * publisher used and transformed to WGS 84 by PostGIS on the way in.
 *
 * <p>Only road cameras with a snapshot are kept. The city publishers (Bilbao, Vitoria-Gasteiz and
 * Donostia's own cameras) give no road at all, and their images are gone: Bilbao answers 404,
 * Vitoria-Gasteiz redirects to a "no signal" picture and Donostia publishes paths without a host.
 *
 * <p>A road shows each picture once. Donostia also lists the GI-20 cameras the Basque Government
 * publishes, some of them twice, and once the feed has moved their images to the new host they are
 * the same snapshots: the road authority's entry is kept, the publisher with the lowest number.
 *
 * <p>A camera is named as a driver would know it ({@link CameraNames}); one published under nothing
 * but its device's code is named after the town or village it stands by, as roads' ends are.
 */
@Service
class CameraIngestion {

    private static final Logger log = LoggerFactory.getLogger(CameraIngestion.class);

    /**
     * Positions outside the Basque Country and its surroundings are publishing mistakes (one A-1
     * camera at Abetxuko is published at latitude 48.88, near Paris); they are stored as unknown.
     */
    private static final String UPSERT = """
            WITH position AS (
                SELECT ST_Transform(ST_SetSRID(ST_MakePoint(CAST(:x AS double precision), CAST(:y AS double precision)),
                                               CAST(:srid AS integer)), 4326) AS point
            )
            INSERT INTO camera (id, source_id, name, road, km, address, image_url, location, updated_at)
            SELECT :id, :sourceId, :name, :road, :km, :address, :imageUrl,
                   CASE WHEN ST_Intersects(point, ST_MakeEnvelope(-3.6, 42.3, -1.6, 43.6, 4326)) THEN point END,
                   :updatedAt
            FROM position
            ON CONFLICT (id) DO UPDATE SET
                source_id = EXCLUDED.source_id, name = EXCLUDED.name, road = EXCLUDED.road, km = EXCLUDED.km,
                address = EXCLUDED.address, image_url = EXCLUDED.image_url, location = EXCLUDED.location,
                updated_at = EXCLUDED.updated_at
            """;

    /** The road authorities come first: 1 is the Basque Government, 2 to 4 the provinces. */
    private static final Comparator<FeedCamera> PREFERRED = Comparator.comparing(
                    (FeedCamera camera) -> camera.sourceId().length())
            .thenComparing(FeedCamera::sourceId)
            .thenComparing(camera -> camera.id().length())
            .thenComparing(FeedCamera::id);

    private final CameraFeed feed;
    private final RoadCourses courses;
    private final JdbcClient jdbc;
    private final Clock clock;

    private static final GeometryFactory WGS84 = new GeometryFactory(new PrecisionModel(), 4326);

    CameraIngestion(CameraFeed feed, RoadCourses courses, JdbcClient jdbc, Clock clock) {
        this.feed = feed;
        this.courses = courses;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    /**
     * @return how many cameras are stored after the refresh
     * @throws com.asierortiz.bidean.feeds.FeedUnavailableException when the list cannot be read; the
     *     stored cameras are then left untouched
     */
    @Transactional
    int refresh() {
        List<FeedCamera> published = feed.fetchAll();
        Set<String> pictures = new HashSet<>();
        List<FeedCamera> cameras = published.stream()
                .filter(camera -> camera.road() != null && camera.imageUrl() != null)
                .sorted(PREFERRED)
                .filter(camera -> pictures.add(camera.road().value() + " " + camera.imageUrl()))
                .toList();
        OffsetDateTime now = OffsetDateTime.ofInstant(clock.instant(), ZoneOffset.UTC);
        for (FeedCamera camera : cameras) {
            FeedPosition position = camera.position();
            jdbc.sql(UPSERT)
                    .param("id", camera.id())
                    .param("sourceId", camera.sourceId())
                    .param("name", CameraNames.readable(camera.name()).orElse(""))
                    .param("road", camera.road() == null ? null : camera.road().value())
                    .param("km", camera.km() == null ? null : camera.km().km())
                    .param("address", camera.address())
                    .param(
                            "imageUrl",
                            camera.imageUrl() == null ? null : camera.imageUrl().toString())
                    .param("x", position == null ? null : position.x())
                    .param("y", position == null ? null : position.y())
                    .param("srid", position == null ? null : position.srid())
                    .param("updatedAt", now)
                    .update();
        }
        nameAfterTheirPlace();
        int removed = jdbc.sql("DELETE FROM camera WHERE NOT (id = ANY(:ids))")
                .param("ids", cameras.stream().map(FeedCamera::id).toArray(String[]::new))
                .update();
        log.info("Cameras refreshed: {} published, {} kept, {} removed", published.size(), cameras.size(), removed);
        return cameras.size();
    }

    /** The cameras left without a name: after the place they stand by, else after their road. */
    private void nameAfterTheirPlace() {
        jdbc.sql("SELECT id, road, ST_X(location) AS x, ST_Y(location) AS y FROM camera WHERE name = ''")
                .query((rs, row) -> {
                    Optional<String> place = rs.getObject("x") == null
                            ? Optional.empty()
                            : courses.placeAt(WGS84.createPoint(new Coordinate(rs.getDouble("x"), rs.getDouble("y"))));
                    return new String[] {rs.getString("id"), place.orElse(rs.getString("road"))};
                })
                .list()
                .forEach(named -> jdbc.sql("UPDATE camera SET name = :name WHERE id = :id")
                        .param("name", named[1])
                        .param("id", named[0])
                        .update());
    }
}
