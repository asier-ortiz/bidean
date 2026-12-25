package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.shared.RoadCode;
import java.util.Collection;
import java.util.List;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

interface IncidentRepository extends JpaRepository<Incident, String> {

    List<Incident> findByStatus(IncidentStatus status);

    long countByStatus(IncidentStatus status);

    List<Incident> findByStatusAndRoadOrderByKmFromAsc(IncidentStatus status, RoadCode road);

    List<Incident> findByStatusAndRoadIn(IncidentStatus status, Collection<RoadCode> roads);

    /** Active incidents whose geometry falls in a viewport; {@code &&} lets PostGIS use the GiST index. */
    @Query(value = """
                    SELECT * FROM incident
                    WHERE status = 'ACTIVE'
                      AND geometry && ST_MakeEnvelope(:minLon, :minLat, :maxLon, :maxLat, 4326)
                      AND ST_Intersects(geometry, ST_MakeEnvelope(:minLon, :minLat, :maxLon, :maxLat, 4326))
                    """, nativeQuery = true)
    List<Incident> findActiveWithin(double minLon, double minLat, double maxLon, double maxLat);
}
