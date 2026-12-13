package com.asierortiz.bidean.history;

import com.asierortiz.bidean.feeds.FeedIncidence;
import com.asierortiz.bidean.feeds.FeedPosition;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Objects;
import org.springframework.batch.infrastructure.item.Chunk;
import org.springframework.batch.infrastructure.item.ItemWriter;
import org.springframework.jdbc.core.simple.JdbcClient;

/**
 * Upserts incidents by publisher id: the same incident is listed on every day it is active, and
 * importing a day again updates it. Positions are transformed to WGS 84 by PostGIS, and those outside
 * the Basque Country and its surroundings are kept as unknown.
 */
class HistoricalIncidentWriter implements ItemWriter<FeedIncidence> {

    private static final String UPSERT = """
            WITH position AS (
                SELECT ST_Transform(ST_SetSRID(ST_MakePoint(CAST(:x AS double precision), CAST(:y AS double precision)),
                                               CAST(:srid AS integer)), 4326) AS point
            )
            INSERT INTO historical_incident (source_id, incidence_id, type, raw_type, cause, level, road, km_from,
                                             km_to, direction, municipality, province, started_at, location, imported_at)
            SELECT CAST(:sourceId AS smallint), :id, :type, :rawType, :cause, :level, :road, :kmFrom, :kmTo, :direction,
                   :municipality, :province, :startedAt,
                   CASE WHEN ST_Intersects(point, ST_MakeEnvelope(-3.6, 42.3, -1.6, 43.6, 4326)) THEN point END,
                   :importedAt
            FROM position
            ON CONFLICT (source_id, incidence_id) DO UPDATE SET
                type = EXCLUDED.type, raw_type = EXCLUDED.raw_type, cause = EXCLUDED.cause, level = EXCLUDED.level,
                road = EXCLUDED.road, km_from = EXCLUDED.km_from, km_to = EXCLUDED.km_to,
                direction = EXCLUDED.direction, municipality = EXCLUDED.municipality, province = EXCLUDED.province,
                started_at = EXCLUDED.started_at, location = EXCLUDED.location, imported_at = EXCLUDED.imported_at
            """;

    private final JdbcClient jdbc;
    private final Clock clock;

    HistoricalIncidentWriter(JdbcClient jdbc, Clock clock) {
        this.jdbc = jdbc;
        this.clock = clock;
    }

    @Override
    public void write(Chunk<? extends FeedIncidence> chunk) {
        OffsetDateTime now = OffsetDateTime.ofInstant(clock.instant(), ZoneOffset.UTC);
        for (FeedIncidence incidence : chunk) {
            FeedPosition position = incidence.position();
            jdbc.sql(UPSERT)
                    .param("sourceId", incidence.sourceId())
                    .param("id", incidence.id())
                    .param("type", incidence.type().name())
                    .param("rawType", incidence.rawType())
                    .param("cause", incidence.cause())
                    .param("level", incidence.level())
                    .param(
                            "road",
                            incidence.road() == null ? null : incidence.road().value())
                    .param(
                            "kmFrom",
                            incidence.from() == null ? null : incidence.from().km())
                    .param(
                            "kmTo",
                            incidence.to() == null ? null : incidence.to().km())
                    .param("direction", incidence.direction())
                    .param("municipality", incidence.municipality())
                    .param("province", incidence.province())
                    .param(
                            "startedAt",
                            OffsetDateTime.ofInstant(Objects.requireNonNull(incidence.startedAt()), ZoneOffset.UTC))
                    .param("x", position == null ? null : position.x())
                    .param("y", position == null ? null : position.y())
                    .param("srid", position == null ? null : position.srid())
                    .param("importedAt", now)
                    .update();
        }
    }
}
