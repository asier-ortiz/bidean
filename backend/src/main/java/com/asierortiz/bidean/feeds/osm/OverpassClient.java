package com.asierortiz.bidean.feeds.osm;

import java.util.List;
import java.util.Map;
import org.jspecify.annotations.Nullable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.service.annotation.GetExchange;
import org.springframework.web.service.annotation.HttpExchange;

/**
 * Declarative HTTP client for an Overpass API instance, the query service of OpenStreetMap;
 * configured through {@code spring.http.serviceclient.overpass.*}.
 */
@HttpExchange(accept = "application/json")
interface OverpassClient {

    @GetExchange("/interpreter")
    OverpassResult interpreter(@RequestParam("data") String query);

    record OverpassResult(List<Element> elements) {}

    /**
     * A way with its tags and the position of each of its nodes ({@code out geom}); a node, at its own;
     * or a relation, with its members.
     */
    record Element(
            String type,
            long id,
            @Nullable Map<String, String> tags,
            @Nullable List<Position> geometry,
            @Nullable Double lat,
            @Nullable Double lon,
            @Nullable List<Member> members) {}

    /**
     * One member of a relation: a way of a boundary, with the position of each of its nodes, and the
     * part it plays ({@code outer}, {@code inner}); or a node or relation, which carry no line.
     */
    record Member(
            String type,
            long ref,
            @Nullable String role,
            @Nullable List<Position> geometry) {}

    record Position(double lat, double lon) {}
}
