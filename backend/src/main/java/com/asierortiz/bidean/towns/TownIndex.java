package com.asierortiz.bidean.towns;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.ConcurrentHashMap;
import java.util.stream.Stream;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.MultiPolygon;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.geom.prep.PreparedGeometry;
import org.locationtech.jts.geom.prep.PreparedGeometryFactory;
import org.locationtech.jts.index.strtree.STRtree;
import org.locationtech.jts.operation.union.UnaryUnionOp;

/**
 * The municipalities in memory: found by slug, by name and by place. Built once from what was
 * imported and never changed, so that readers need no lock; a new import builds another.
 */
final class TownIndex {

    /**
     * @param aliases the other slugs the town answers to, none of them another town's
     * @param population inhabitants, when known
     */
    record Entry(
            Town town,
            MultiPolygon area,
            PreparedGeometry prepared,
            List<String> aliases,
            @Nullable Integer population) {}

    /** What is kept of a municipality. */
    record Stored(
            String slug,
            String name,
            List<String> otherNames,
            String ineCode,
            @Nullable Integer population,
            MultiPolygon area) {}

    static final TownIndex EMPTY = new TownIndex(List.of());

    private final List<Entry> entries;
    private final Map<String, Entry> bySlug = new HashMap<>();
    private final STRtree byPlace = new STRtree();
    /** Each province's ground, put together the first time it is asked for: a second or so of work. */
    private final Map<Province, Optional<MultiPolygon>> provinces = new ConcurrentHashMap<>();

    TownIndex(List<Stored> stored) {
        Map<String, Set<String>> claimed = new HashMap<>();
        Set<String> slugs = new HashSet<>();
        stored.forEach(town -> slugs.add(town.slug()));
        // A shorter slug is a town's only when no other town could be meant by it.
        for (Stored town : stored) {
            for (String alias : shorter(town)) {
                claimed.computeIfAbsent(alias, any -> new HashSet<>()).add(town.slug());
            }
        }
        List<Entry> built = new ArrayList<>();
        for (Stored town : stored) {
            List<String> aliases = shorter(town).stream()
                    .filter(alias ->
                            !slugs.contains(alias) && claimed.get(alias).size() == 1)
                    .toList();
            Entry entry = new Entry(
                    new Town(town.slug(), town.name(), otherNames(town), Province.ofIneCode(town.ineCode())),
                    town.area(),
                    PreparedGeometryFactory.prepare(town.area()),
                    aliases,
                    town.population());
            built.add(entry);
            bySlug.put(town.slug(), entry);
            byPlace.insert(town.area().getEnvelopeInternal(), entry);
        }
        built.forEach(entry -> entry.aliases().forEach(alias -> bySlug.put(alias, entry)));
        built.sort(Comparator.comparing(entry -> fold(entry.town().name())));
        this.entries = List.copyOf(built);
        byPlace.build();
    }

    List<Entry> entries() {
        return entries;
    }

    Optional<Entry> find(String slug) {
        return Optional.ofNullable(bySlug.get(slug));
    }

    /**
     * By the whole name first. Then, for a bilingual name, by its two names: the feeds may write them
     * the other way round, or OpenStreetMap one of them in another spelling, so one that is a town's is
     * enough as long as the other is not another's. Last, for names joined by a hyphen the other way
     * round, by both, which must be the same town's: half a compound name may be a town of its own.
     */
    Optional<Entry> named(String name) {
        Entry whole = bySlug.get(slug(name));
        if (whole != null) {
            return Optional.of(whole);
        }
        if (name.contains("/")) {
            Set<Entry> found = new HashSet<>();
            for (String part : name.split("/")) {
                Entry entry = bySlug.get(slug(part));
                if (entry != null) {
                    found.add(entry);
                }
            }
            return found.size() == 1 ? Optional.of(found.iterator().next()) : Optional.empty();
        }
        List<Entry> halves = Arrays.stream(name.split("-"))
                .map(part -> bySlug.get(slug(part)))
                .toList();
        boolean one = halves.size() > 1
                && halves.stream().allMatch(Objects::nonNull)
                && halves.stream().distinct().count() == 1;
        return one ? Optional.of(halves.getFirst()) : Optional.empty();
    }

    /** The ground of a province's municipalities together; empty when it has none. */
    Optional<MultiPolygon> area(Province province) {
        return provinces.computeIfAbsent(province, this::together);
    }

    private Optional<MultiPolygon> together(Province province) {
        List<Geometry> areas = entries.stream()
                .filter(entry -> entry.town().province() == province)
                .map(entry -> (Geometry) entry.area())
                .toList();
        if (areas.isEmpty()) {
            return Optional.empty();
        }
        Geometry union = UnaryUnionOp.union(areas);
        List<Polygon> polygons = new ArrayList<>();
        for (int i = 0; i < union.getNumGeometries(); i++) {
            if (union.getGeometryN(i) instanceof Polygon polygon) {
                polygons.add(polygon);
            }
        }
        return polygons.isEmpty()
                ? Optional.empty()
                : Optional.of(union.getFactory().createMultiPolygon(polygons.toArray(Polygon[]::new)));
    }

    @SuppressWarnings("unchecked")
    List<Entry> crossedBy(Geometry geometry) {
        if (geometry.isEmpty()) {
            return List.of();
        }
        List<Entry> near = byPlace.query(geometry.getEnvelopeInternal());
        return near.stream()
                .filter(entry -> entry.prepared().intersects(geometry))
                .sorted(Comparator.comparing(entry -> fold(entry.town().name())))
                .toList();
    }

    /**
     * A name as a slug: lower case, without accents, hyphens for everything else. {@code Donostia/San
     * Sebastián} is {@code donostia-san-sebastian}, and so is the feeds' {@code Donostia-San Sebastián}.
     */
    static String slug(String name) {
        return fold(name).replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
    }

    private static String fold(String name) {
        return Normalizer.normalize(name, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT);
    }

    /** The slugs a town may also be looked for under: its other names, and each name of a bilingual one. */
    private static Set<String> shorter(Stored town) {
        Set<String> slugs = new LinkedHashSet<>();
        Stream.concat(town.otherNames().stream(), Arrays.stream(town.name().split("/")))
                .map(TownIndex::slug)
                .filter(slug -> !slug.isEmpty() && !slug.equals(town.slug()))
                .forEach(slugs::add);
        return slugs;
    }

    /** The other names that the name it goes by does not already show. */
    private static List<String> otherNames(Stored town) {
        Set<String> shown = new HashSet<>();
        shown.add(slug(town.name()));
        Arrays.stream(town.name().split("/")).map(TownIndex::slug).forEach(shown::add);
        return town.otherNames().stream().filter(name -> shown.add(slug(name))).toList();
    }
}
