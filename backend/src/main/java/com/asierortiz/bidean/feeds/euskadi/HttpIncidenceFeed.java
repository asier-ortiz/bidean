package com.asierortiz.bidean.feeds.euskadi;

import com.asierortiz.bidean.feeds.FeedIncidence;
import com.asierortiz.bidean.feeds.FeedIncidencePage;
import com.asierortiz.bidean.feeds.FeedUnavailableException;
import com.asierortiz.bidean.feeds.IncidenceFeed;
import com.asierortiz.bidean.feeds.euskadi.EuskadiTrafficClient.IncidenceItem;
import com.asierortiz.bidean.feeds.euskadi.EuskadiTrafficClient.IncidencePage;
import com.asierortiz.bidean.feeds.status.FeedName;
import com.asierortiz.bidean.feeds.status.FeedStatusRecorder;
import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.KilometrePoint;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeParseException;
import java.util.Locale;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClientException;

@Component
class HttpIncidenceFeed implements IncidenceFeed {

    /** The API writes local times without an offset. */
    static final ZoneId BASQUE_TIME = ZoneId.of("Europe/Madrid");

    private final EuskadiDownloader downloader;
    private final FeedStatusRecorder status;

    HttpIncidenceFeed(EuskadiDownloader downloader, FeedStatusRecorder status) {
        this.downloader = downloader;
        this.status = status;
    }

    @Override
    public FeedIncidencePage page(LocalDate day, int page) {
        try {
            IncidencePage result = downloader.incidences(day, page);
            status.succeeded(FeedName.EUSKADI_INCIDENCES, null);
            return new FeedIncidencePage(
                    Math.max(1, result.totalPages()),
                    result.incidences().stream()
                            .map(HttpIncidenceFeed::toIncidence)
                            .toList());
        } catch (RestClientException e) {
            status.failed(FeedName.EUSKADI_INCIDENCES, e);
            throw new FeedUnavailableException("Open Data Euskadi incidences of " + day + " unavailable", e);
        }
    }

    static FeedIncidence toIncidence(IncidenceItem item) {
        String rawType = blankToNull(item.incidenceType());
        String cause = blankToNull(item.cause());
        String normalisedType = rawType == null ? "" : rawType.toLowerCase(Locale.ROOT);
        KilometrePoint from = KilometrePoint.parse(item.pkStart()).orElse(null);
        return new FeedIncidence(
                item.sourceId(),
                item.incidenceId(),
                type(normalisedType, cause),
                rawType,
                cause,
                blankToNull(item.incidenceLevel()),
                normalisedType.startsWith("puertos") || normalisedType.startsWith("vialidad invernal"),
                EuskadiNames.road(item.road(), from),
                from,
                KilometrePoint.parse(item.pkEnd()).orElse(null),
                blankToNull(item.direction()),
                EuskadiNames.municipality(item.cityTown()),
                blankToNull(item.province()),
                startedAt(item.startDate()),
                EuskadiPositions.parse(item.latitude(), item.longitude()));
    }

    /**
     * The REST types mapped to Bidean's. "Seguridad vial" (road safety) is mostly breakdowns; the rest
     * of it (oil or fuel spills, falling objects) are obstructions.
     */
    static IncidentType type(String type, @Nullable String cause) {
        return switch (type) {
            case "accidente" -> IncidentType.ACCIDENT;
            case "seguridad vial" ->
                cause != null && cause.toLowerCase(Locale.ROOT).startsWith("aver")
                        ? IncidentType.BREAKDOWN
                        : IncidentType.OBSTRUCTION;
            case "obras", "obra" -> IncidentType.ROADWORKS;
            case "meteorológica", "puertos de montaña", "vialidad invernal tramos" -> IncidentType.WEATHER;
            case "eventos", "evento" -> IncidentType.EVENT;
            default -> IncidentType.OTHER;
        };
    }

    static @Nullable Instant startedAt(@Nullable String localTime) {
        if (localTime == null || localTime.isBlank()) {
            return null;
        }
        try {
            return LocalDateTime.parse(localTime.strip()).atZone(BASQUE_TIME).toInstant();
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    private static @Nullable String blankToNull(@Nullable String value) {
        return value == null || value.isBlank() ? null : value.strip();
    }
}
