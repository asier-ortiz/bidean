package com.asierortiz.bidean.passes;

import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.towns.Province;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.List;
import org.jspecify.annotations.Nullable;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import org.springframework.transaction.annotation.Transactional;

@Repository
class JdbcMountainPasses {

    /** The most restrictive first, then by road and name. */
    static final Comparator<MountainPass> BY_SEVERITY = Comparator.comparing((MountainPass pass) ->
                    pass.worst() == PassState.UNKNOWN ? -1 : pass.worst().ordinal())
            .reversed()
            .thenComparing(pass -> String.valueOf(pass.road()))
            .thenComparing(pass -> String.valueOf(pass.name()));

    private final JdbcClient jdbc;

    JdbcMountainPasses(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Replaces every pass with the latest bulletin's. */
    @Transactional
    void replace(List<MountainPass> passes) {
        jdbc.sql("DELETE FROM mountain_pass").update();
        for (MountainPass pass : passes) {
            jdbc.sql("""
                            INSERT INTO mountain_pass (id, name, road, province, direction, cause, cars, lorries,
                                                       articulated, level, reported_at, location)
                            VALUES (:id, :name, :road, :province, :direction, :cause, :cars, :lorries, :articulated,
                                    :level, :reportedAt,
                                    ST_SetSRID(ST_MakePoint(CAST(:longitude AS DOUBLE PRECISION),
                                                            CAST(:latitude AS DOUBLE PRECISION)), 4326))
                            """)
                    .param("id", pass.id())
                    .param("name", pass.name())
                    .param("road", pass.road())
                    .param(
                            "province",
                            pass.province() == null ? null : pass.province().name())
                    .param("direction", pass.direction())
                    .param("cause", pass.cause())
                    .param("cars", pass.cars().name())
                    .param("lorries", pass.lorries().name())
                    .param("articulated", pass.articulated().name())
                    .param("level", pass.level())
                    .param("reportedAt", OffsetDateTime.ofInstant(pass.reportedAt(), ZoneOffset.UTC))
                    .param("longitude", pass.longitude())
                    .param("latitude", pass.latitude())
                    .update();
        }
    }

    /** The passes reported since a time, on one road or all, the most restrictive first. */
    List<MountainPass> reportedSince(Instant since, @Nullable RoadCode road) {
        return jdbc
                .sql("""
                        SELECT id, name, road, province, direction, cause, cars, lorries, articulated, level, reported_at,
                               ST_X(location) AS longitude, ST_Y(location) AS latitude
                        FROM mountain_pass
                        WHERE reported_at >= :since AND (CAST(:road AS TEXT) IS NULL OR road = :road)
                        """)
                .param("since", OffsetDateTime.ofInstant(since, ZoneOffset.UTC))
                .param("road", road == null ? null : road.value())
                .query((rs, row) -> new MountainPass(
                        rs.getString("id"),
                        rs.getString("name"),
                        rs.getString("road"),
                        rs.getString("province") == null ? null : Province.valueOf(rs.getString("province")),
                        rs.getString("direction"),
                        rs.getString("cause"),
                        PassState.valueOf(rs.getString("cars")),
                        PassState.valueOf(rs.getString("lorries")),
                        PassState.valueOf(rs.getString("articulated")),
                        rs.getString("level"),
                        rs.getTimestamp("reported_at").toInstant(),
                        rs.getObject("longitude", Double.class),
                        rs.getObject("latitude", Double.class)))
                .list()
                .stream()
                .sorted(BY_SEVERITY)
                .toList();
    }
}
