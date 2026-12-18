package com.asierortiz.bidean.feeds.osm;

import com.asierortiz.bidean.feeds.FeedTown;
import com.asierortiz.bidean.feeds.FeedUnavailableException;
import com.asierortiz.bidean.feeds.TownFeed;
import com.asierortiz.bidean.feeds.osm.OverpassClient.Element;
import com.asierortiz.bidean.feeds.osm.OverpassClient.Member;
import com.asierortiz.bidean.feeds.osm.OverpassClient.Position;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.MultiPolygon;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.geom.PrecisionModel;
import org.locationtech.jts.operation.polygonize.Polygonizer;
import org.locationtech.jts.operation.union.UnaryUnionOp;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClientException;

/**
 * Reads from OpenStreetMap, through Overpass, the municipalities of the Basque Country: the boundary
 * relations of administrative level 8 that carry a code of the National Statistics Institute. A
 * relation's limit comes as the ways that draw it, each shared with a neighbour; they are joined here
 * into the ground the municipality covers.
 */
@Component
class OverpassTownFeed implements TownFeed {

    private static final Logger log = LoggerFactory.getLogger(OverpassTownFeed.class);

    /**
     * {@code out geom} and not {@code out tags geom}: a relation's geometry comes on its members, which
     * the shorter output leaves out.
     */
    static final String QUERY = """
            [out:json][timeout:300];
            area["ISO3166-2"="ES-PV"]->.euskadi;
            relation["boundary"="administrative"]["admin_level"="8"]["ine:municipio"](area.euskadi);
            out geom;
            """;

    /**
     * Araba, Gipuzkoa and Bizkaia: the query also brings neighbours that share a limit with them, and
     * the Treviño enclave.
     */
    private static final Pattern BASQUE_CODE = Pattern.compile("(01|20|48)\\d{3}");

    /**
     * The tags that carry another name of a place, in Spanish or Basque or in neither: {@code name:eu},
     * {@code alt_name:es}, {@code old_name}, and former names with their years ({@code
     * old_name:-2010}, {@code old_name:2003-2014}). Names in other languages are left out.
     */
    private static final Pattern OTHER_NAME = Pattern.compile("name:(es|eu)|(alt|old)_name(:(es|eu|[0-9-]+))?");

    private static final GeometryFactory WGS84 = new GeometryFactory(new PrecisionModel(), 4326);

    private final OverpassDownloader downloader;

    OverpassTownFeed(OverpassDownloader downloader) {
        this.downloader = downloader;
    }

    @Override
    public List<FeedTown> towns() {
        List<Element> elements;
        try {
            elements = downloader.query(QUERY).elements();
        } catch (RestClientException e) {
            throw new FeedUnavailableException("OpenStreetMap (Overpass) unavailable", e);
        }
        List<FeedTown> towns = new ArrayList<>();
        for (Element element : elements) {
            Map<String, String> tags = element.tags();
            List<Member> members = element.members();
            if (!"relation".equals(element.type()) || tags == null || members == null) {
                continue;
            }
            String code = tags.getOrDefault("ine:municipio", "").strip();
            String name = tags.getOrDefault("name", "").strip();
            if (!BASQUE_CODE.matcher(code).matches() || name.isEmpty()) {
                continue;
            }
            MultiPolygon area = area(members);
            if (area.isEmpty()) {
                log.warn("The limit of {} does not close; the municipality is left out", name);
                continue;
            }
            towns.add(new FeedTown(
                    code, unspaced(name), otherNames(tags, unspaced(name)), number(tags.get("population")), area));
        }
        return towns;
    }

    /**
     * The ground within a boundary's ways: what the outer ones enclose, less what the inner ones do
     * (another municipality's ground inside this one). Empty when the outer ways do not close a ring.
     */
    static MultiPolygon area(List<Member> members) {
        Geometry outer = enclosed(members, false);
        if (outer.isEmpty()) {
            return WGS84.createMultiPolygon();
        }
        Geometry inner = enclosed(members, true);
        Geometry ground = inner.isEmpty() ? outer : outer.difference(inner);
        List<Polygon> polygons = new ArrayList<>();
        for (int i = 0; i < ground.getNumGeometries(); i++) {
            if (ground.getGeometryN(i) instanceof Polygon polygon && !polygon.isEmpty()) {
                polygons.add(polygon);
            }
        }
        return WGS84.createMultiPolygon(polygons.toArray(Polygon[]::new));
    }

    /** What the ways of one role enclose, each ring of them a polygon of its own. */
    private static Geometry enclosed(List<Member> members, boolean inner) {
        Polygonizer polygonizer = new Polygonizer();
        for (Member member : members) {
            List<Position> positions = member.geometry();
            if (!"way".equals(member.type()) || positions == null || positions.size() < 2) {
                continue;
            }
            if ("inner".equals(member.role()) != inner) {
                continue;
            }
            polygonizer.add(WGS84.createLineString(positions.stream()
                    .map(position -> new Coordinate(position.lon(), position.lat()))
                    .toArray(Coordinate[]::new)));
        }
        @SuppressWarnings("unchecked")
        Collection<Polygon> polygons = polygonizer.getPolygons();
        return polygons.isEmpty() ? WGS84.createMultiPolygon() : UnaryUnionOp.union(polygons, WGS84);
    }

    /** OpenStreetMap spaces the slash of a bilingual name; the feeds do not. */
    private static String unspaced(String name) {
        return name.replaceAll("\\s*/\\s*", "/");
    }

    /** Every other name the tags give, several in one tag parted by semicolons, each once. */
    private static List<String> otherNames(Map<String, String> tags, String name) {
        Set<String> names = new LinkedHashSet<>();
        tags.entrySet().stream()
                .filter(tag -> OTHER_NAME.matcher(tag.getKey()).matches())
                .sorted(Map.Entry.comparingByKey())
                .flatMap(tag -> Arrays.stream(tag.getValue().split(";")))
                .map(other -> unspaced(other.strip()))
                .filter(other -> !other.isEmpty() && !other.equals(name))
                .forEach(names::add);
        return List.copyOf(names);
    }

    private static @Nullable Integer number(@Nullable String raw) {
        try {
            return raw == null ? null : Integer.valueOf(raw.strip());
        } catch (NumberFormatException e) {
            return null;
        }
    }
}
