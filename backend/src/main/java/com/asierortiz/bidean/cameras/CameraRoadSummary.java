package com.asierortiz.bidean.cameras;

import com.asierortiz.bidean.shared.RoadCode;
import java.util.List;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

@Component
class CameraRoadSummary implements CamerasByRoad {

    private final JdbcClient jdbc;

    CameraRoadSummary(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<RoadCameras> summarize() {
        return jdbc.sql("""
                        SELECT road, count(*) AS cameras, min(km) AS km_min, max(km) AS km_max
                        FROM camera
                        WHERE road IS NOT NULL
                        GROUP BY road
                        """)
                .query((rs, row) -> new RoadCameras(
                        new RoadCode(rs.getString("road")),
                        rs.getInt("cameras"),
                        rs.getObject("km_min", Double.class),
                        rs.getObject("km_max", Double.class)))
                .list();
    }
}
