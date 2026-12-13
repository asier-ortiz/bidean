package com.asierortiz.bidean.feeds.euskadi;

import java.util.List;
import org.jspecify.annotations.Nullable;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.service.annotation.GetExchange;
import org.springframework.web.service.annotation.HttpExchange;

/**
 * Declarative HTTP client for the Open Data Euskadi traffic API; configured through
 * {@code spring.http.serviceclient.euskadi.*}. Every value arrives as a string, as published.
 */
@HttpExchange(accept = "application/json")
interface EuskadiTrafficClient {

    /** Pages start at 1 and always hold 20 items; the API ignores any page size. */
    @GetExchange("/cameras")
    CameraPage cameras(@RequestParam("_page") int page);

    /** Incidents active on a day, from every publisher, newest first; 20 per page. */
    @GetExchange("/incidences/byDate/{year}/{month}/{day}")
    IncidencePage incidences(
            @PathVariable int year, @PathVariable int month, @PathVariable int day, @RequestParam("_page") int page);

    record CameraPage(int totalItems, int totalPages, int currentPage, List<CameraItem> cameras) {}

    record IncidencePage(int totalItems, int totalPages, int currentPage, List<IncidenceItem> incidences) {}

    /** {@code startDate} is local time without an offset; kilometres are in km, as text. */
    record IncidenceItem(
            String incidenceId,
            String sourceId,
            @Nullable String incidenceType,
            @Nullable String cause,
            @Nullable String incidenceLevel,
            @Nullable String road,
            @Nullable String pkStart,
            @Nullable String pkEnd,
            @Nullable String direction,
            @Nullable String cityTown,
            @Nullable String province,
            @Nullable String startDate,
            @Nullable String latitude,
            @Nullable String longitude) {}

    /** Coordinates are WGS 84 for most publishers and UTM 30N (northing in "latitude") for Bizkaia. */
    record CameraItem(
            String cameraId,
            String sourceId,
            @Nullable String cameraName,
            @Nullable String latitude,
            @Nullable String longitude,
            @Nullable String road,
            @Nullable String kilometer,
            @Nullable String address,
            @Nullable String urlImage) {}
}
