package com.asierortiz.bidean.towns;

import com.asierortiz.bidean.feeds.FeedTown;
import com.asierortiz.bidean.towns.TownIndex.Entry;
import com.asierortiz.bidean.towns.TownIndex.Stored;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicReference;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.MultiPolygon;
import org.locationtech.jts.geom.PrecisionModel;
import org.locationtech.jts.io.ParseException;
import org.locationtech.jts.io.WKBReader;
import org.locationtech.jts.io.WKBWriter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Keeps the municipalities in PostGIS and serves them from memory. */
@Component
class JdbcTownAreas implements TownAreas {

    private static final Logger log = LoggerFactory.getLogger(JdbcTownAreas.class);

    private final JdbcClient jdbc;
    private final AtomicReference<TownIndex> index = new AtomicReference<>(TownIndex.EMPTY);

    JdbcTownAreas(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public List<Town> all() {
        return index.get().entries().stream().map(Entry::town).toList();
    }

    @Override
    public Optional<Town> find(String slug) {
        return index.get().find(slug).map(Entry::town);
    }

    @Override
    public Optional<Town> named(String name) {
        return index.get().named(name).map(Entry::town);
    }

    @Override
    public List<Town> crossedBy(Geometry geometry) {
        return index.get().crossedBy(geometry).stream().map(Entry::town).toList();
    }

    @Override
    public Optional<MultiPolygon> area(String slug) {
        return index.get()
                .find(slug)
                .filter(entry -> entry.town().slug().equals(slug))
                .map(Entry::area);
    }

    @Override
    public List<Town> in(Province province) {
        return entries(province).stream().map(Entry::town).toList();
    }

    @Override
    public Optional<MultiPolygon> area(Province province) {
        return index.get().area(province);
    }

    /** The municipalities of a province with what the index knows of each, by name. */
    List<Entry> entries(Province province) {
        return index.get().entries().stream()
                .filter(entry -> entry.town().province() == province)
                .toList();
    }

    /** Every municipality with what the index knows of it besides. */
    List<Entry> entries() {
        return index.get().entries();
    }

    Optional<Entry> entry(String slug) {
        return index.get().find(slug);
    }

    int count() {
        return index.get().entries().size();
    }

    /**
     * Replaces every municipality with a new import's. A slug is the name as a URL writes it; should
     * two municipalities share a name, the second and later ones carry their province too.
     */
    @Transactional
    void replace(List<FeedTown> towns, Instant at) {
        jdbc.sql("DELETE FROM town").update();
        WKBWriter writer = new WKBWriter(2, false);
        Set<String> taken = new HashSet<>();
        // The largest first, so that it is the smaller of two namesakes that carries its province.
        List<FeedTown> ordered = towns.stream()
                .sorted(Comparator.comparing((FeedTown town) -> town.population() == null ? 0 : town.population())
                        .reversed()
                        .thenComparing(FeedTown::ineCode))
                .toList();
        for (FeedTown town : ordered) {
            String slug = TownIndex.slug(town.name());
            if (slug.isEmpty() || !taken.add(slug)) {
                slug = (slug.isEmpty() ? "" : slug + "-")
                        + Province.ofIneCode(town.ineCode()).name().toLowerCase(Locale.ROOT);
                if (!taken.add(slug)) {
                    slug = slug + "-" + town.ineCode();
                    taken.add(slug);
                }
            }
            jdbc.sql("""
                            INSERT INTO town (slug, name, other_names, ine_code, population, area, imported_at)
                            VALUES (:slug, :name, :otherNames, :ineCode, :population,
                                    ST_SetSRID(ST_GeomFromWKB(:area), 4326), :at)
                            """)
                    .param("slug", slug)
                    .param("name", town.name())
                    .param("otherNames", String.join(";", town.otherNames()))
                    .param("ineCode", town.ineCode())
                    .param("population", town.population())
                    .param("area", writer.write(town.area()))
                    .param("at", OffsetDateTime.ofInstant(at, ZoneOffset.UTC))
                    .update();
        }
    }

    /** When the municipalities were last imported; empty before the first import. */
    Optional<Instant> lastImport() {
        return jdbc.sql("SELECT max(imported_at) FROM town")
                .query(OffsetDateTime.class)
                .optional()
                .map(OffsetDateTime::toInstant);
    }

    void load() {
        WKBReader reader = new WKBReader(new GeometryFactory(new PrecisionModel(), 4326));
        List<Stored> stored = new ArrayList<>();
        jdbc.sql("SELECT slug, name, other_names, ine_code, population, ST_AsBinary(area) AS area FROM town")
                .query(rs -> {
                    try {
                        if (reader.read(rs.getBytes("area")) instanceof MultiPolygon area) {
                            stored.add(new Stored(
                                    rs.getString("slug"),
                                    rs.getString("name"),
                                    Arrays.stream(rs.getString("other_names").split(";"))
                                            .filter(name -> !name.isEmpty())
                                            .toList(),
                                    rs.getString("ine_code"),
                                    rs.getObject("population", Integer.class),
                                    area));
                        }
                    } catch (ParseException e) {
                        log.warn("Unreadable limit of {}", rs.getString("name"), e);
                    }
                });
        index.set(new TownIndex(stored));
        log.info("Towns loaded: {} municipalities", stored.size());
    }
}
