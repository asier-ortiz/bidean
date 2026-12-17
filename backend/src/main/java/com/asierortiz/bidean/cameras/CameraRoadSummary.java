package com.asierortiz.bidean.cameras;

import com.asierortiz.bidean.shared.RoadCode;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import org.locationtech.jts.geom.Envelope;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

@Component
class CameraRoadSummary implements CamerasByRoad {

    private final JdbcClient jdbc;
    private final Clock clock;

    CameraRoadSummary(JdbcClient jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Override
    public List<RoadCameras> summarize() {
        return jdbc.sql("""
                        SELECT road,
                               count(*) FILTER (WHERE image_at IS NULL OR image_at >= :since) AS cameras,
                               min(km) AS km_min, max(km) AS km_max
                        FROM camera
                        WHERE road IS NOT NULL
                        GROUP BY road
                        """)
                .param(
                        "since",
                        OffsetDateTime.ofInstant(clock.instant().minus(CameraSnapshots.SILENT_AFTER), ZoneOffset.UTC))
                .query((rs, row) -> new RoadCameras(
                        new RoadCode(rs.getString("road")),
                        rs.getInt("cameras"),
                        rs.getObject("km_min", Double.class),
                        rs.getObject("km_max", Double.class)))
                .list();
    }

    @Override
    public Optional<Envelope> extent(RoadCode road) {
        return jdbc.sql("""
                        SELECT min(ST_X(location)) AS min_lon, max(ST_X(location)) AS max_lon,
                               min(ST_Y(location)) AS min_lat, max(ST_Y(location)) AS max_lat
                        FROM camera
                        WHERE road = :road AND location IS NOT NULL
                        HAVING count(*) > 0
                        """)
                .param("road", road.value())
                .query((rs, row) -> new Envelope(
                        rs.getDouble("min_lon"),
                        rs.getDouble("max_lon"),
                        rs.getDouble("min_lat"),
                        rs.getDouble("max_lat")))
                .optional();
    }

    @Override
    public List<CameraPosition> positions() {
        return jdbc.sql("""
                        SELECT road, km, ST_X(location) AS lon, ST_Y(location) AS lat
                        FROM camera
                        WHERE road IS NOT NULL AND km IS NOT NULL AND location IS NOT NULL
                        ORDER BY road, km
                        """)
                .query((rs, row) -> new CameraPosition(
                        new RoadCode(rs.getString("road")),
                        rs.getDouble("km"),
                        rs.getDouble("lon"),
                        rs.getDouble("lat")))
                .list();
    }
}
