package com.asierortiz.bidean.cameras;

import com.asierortiz.bidean.shared.RoadCode;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface CameraRepository extends JpaRepository<Camera, String> {

    List<Camera> findByRoadOrderByKmAsc(RoadCode road);

    @Query(value = """
                    SELECT * FROM camera
                    WHERE location && ST_MakeEnvelope(:minLon, :minLat, :maxLon, :maxLat, 4326)
                    ORDER BY road, km
                    """, nativeQuery = true)
    List<Camera> findWithin(double minLon, double minLat, double maxLon, double maxLat);
}
