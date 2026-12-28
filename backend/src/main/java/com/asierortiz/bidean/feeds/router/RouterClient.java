package com.asierortiz.bidean.feeds.router;

import com.fasterxml.jackson.annotation.JsonProperty;
import java.util.List;
import org.jspecify.annotations.Nullable;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.service.annotation.GetExchange;
import org.springframework.web.service.annotation.HttpExchange;

/**
 * Declarative HTTP client for Bidean's own routing engine, OSRM with its map inside
 * ({@code router/Dockerfile}); configured through {@code spring.http.serviceclient.router.*}.
 */
@HttpExchange(accept = "application/json")
interface RouterClient {

    /**
     * A drive by car through the places given.
     *
     * @param places {@code longitude,latitude} pairs joined by semicolons
     * @param steps asks for what the drive is made of, each stretch with the code of its road
     * @param overview {@code false} leaves out the line of the whole drive, which nothing here draws
     * @param alternatives how many other ways of making the drive to look for
     * @param exclude a class of road to keep off ({@code toll}); null for none
     */
    @GetExchange("/route/v1/driving/{places}")
    RouteResult route(
            @PathVariable String places,
            @RequestParam boolean steps,
            @RequestParam String overview,
            @RequestParam int alternatives,
            @RequestParam(required = false) @Nullable String exclude);

    /**
     * @param code {@code Ok}, or what went wrong: {@code NoRoute}, {@code NoSegment}, {@code TooBig}…
     * @param dataVersion the day the map is of, as the image was told when it was built
     */
    record RouteResult(
            String code,
            @Nullable String message,
            @JsonProperty("data_version") @Nullable String dataVersion,
            @Nullable List<Route> routes) {}

    /** Distances in metres, durations in seconds. A drive between two places has one leg. */
    record Route(double distance, double duration, List<Leg> legs) {}

    record Leg(List<Step> steps) {}

    /**
     * A stretch along one way of the map, and the turn that leads into it.
     *
     * @param ref the way's road code as OpenStreetMap writes it ({@code N-622}, {@code N-I}), two
     *     joined by a semicolon where two roads share it; absent on a street or a slip road
     * @param geometry the line it is driven along, as an encoded polyline of five decimals
     */
    record Step(
            double distance,
            @Nullable String ref,
            Maneuver maneuver,
            @Nullable List<Intersection> intersections,
            @Nullable String geometry) {}

    /** @param location where the step starts: longitude, then latitude */
    record Maneuver(List<Double> location) {}

    /** @param classes what the way out of it is, as the engine's profile sorts ways: {@code toll}, {@code motorway}… */
    record Intersection(@Nullable List<String> classes) {}
}
