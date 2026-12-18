package com.asierortiz.bidean.feeds.euskalmet;

import com.asierortiz.bidean.feeds.FeedUnavailableException;
import com.asierortiz.bidean.feeds.FeedWarningForecast;
import com.asierortiz.bidean.feeds.WeatherWarningFeed;
import com.asierortiz.bidean.feeds.euskalmet.EuskalmetClient.Forecast;
import com.asierortiz.bidean.feeds.euskalmet.EuskalmetClient.Issued;
import com.asierortiz.bidean.feeds.status.FeedName;
import com.asierortiz.bidean.feeds.status.FeedStatusRecorder;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClientException;

@Component
class HttpWeatherWarningFeed implements WeatherWarningFeed {

    /**
     * The zones Euskalmet warns by, on land: the coast and the interior of Bizkaia and of Gipuzkoa, the
     * centre of Álava ({@code TRANSITION}) and its south along the Ebro ({@code CORE}). The sea is the
     * seventh, and no road crosses it.
     */
    static final List<String> ZONES =
            List.of("BIZKAIA_COAST", "BIZKAIA_INTERIOR", "GIPUZKOA_COAST", "GIPUZKOA_INTERIOR", "TRANSITION", "CORE");

    /** A day is the Basque Country's: the service gives its start in UTC. */
    static final ZoneId BASQUE_TIME = ZoneId.of("Europe/Madrid");

    private static final DateTimeFormatter DIGITS = DateTimeFormatter.BASIC_ISO_DATE;

    private final EuskalmetDownloader downloader;
    private final EuskalmetToken token;
    private final FeedStatusRecorder status;

    HttpWeatherWarningFeed(EuskalmetDownloader downloader, EuskalmetToken token, FeedStatusRecorder status) {
        this.downloader = downloader;
        this.token = token;
        this.status = status;
    }

    @Override
    public boolean configured() {
        return token.configured();
    }

    @Override
    public List<FeedWarningForecast> issuedOn(LocalDate day) {
        if (!configured()) {
            return List.of();
        }
        try {
            List<FeedWarningForecast> forecasts = new ArrayList<>();
            for (String zone : ZONES) {
                for (Issued issued : downloader.issued(zone, day)) {
                    date(issued)
                            .map(date -> downloader.forecast(zone, day, date))
                            .flatMap(forecast -> forecast(zone, forecast))
                            .ifPresent(forecasts::add);
                }
            }
            status.succeeded(
                    FeedName.EUSKALMET_WARNINGS,
                    forecasts.stream()
                            .map(FeedWarningForecast::issuedAt)
                            .max(Instant::compareTo)
                            .orElse(null));
            return List.copyOf(forecasts);
        } catch (RestClientException | IllegalStateException e) {
            status.failed(FeedName.EUSKALMET_WARNINGS, e);
            throw new FeedUnavailableException("Euskalmet's warnings issued on " + day + " unavailable", e);
        }
    }

    /** The day an address is for: its last eight digits. */
    private static Optional<String> date(Issued issued) {
        String key = issued.key();
        int last = key == null ? -1 : key.lastIndexOf('/');
        return last < 0
                ? Optional.empty()
                : Optional.of(key.substring(last + 1)).filter(date -> date.matches("\\d{8}"));
    }

    /** An answer as Bidean keeps it; empty when it lacks its day, its time or its level. */
    static Optional<FeedWarningForecast> forecast(String zone, Forecast forecast) {
        Instant issuedAt = instant(forecast.at());
        Instant start = instant(forecast.forDay());
        if (issuedAt == null || start == null || forecast.severity() == null) {
            return Optional.empty();
        }
        List<FeedWarningForecast.Item> items = forecast.items() == null
                ? List.of()
                : forecast.items().stream()
                        .filter(item -> item.cause() != null)
                        .map(item -> new FeedWarningForecast.Item(
                                item.cause(),
                                item.descriptionByLang() == null
                                        ? null
                                        : text(item.descriptionByLang().spanish()),
                                item.descriptionByLang() == null
                                        ? null
                                        : text(item.descriptionByLang().basque())))
                        .toList();
        return Optional.of(new FeedWarningForecast(
                zone, start.atZone(BASQUE_TIME).toLocalDate(), issuedAt, forecast.severity(), items));
    }

    /** The service's words without the dash they open with and the spaces around them. */
    private static @Nullable String text(@Nullable String words) {
        if (words == null) {
            return null;
        }
        String clean = words.strip().replaceFirst("^-\\s*", "").replaceAll("\\s+", " ");
        return clean.isEmpty() ? null : clean;
    }

    private static @Nullable Instant instant(@Nullable String text) {
        if (text == null) {
            return null;
        }
        try {
            return Instant.parse(text);
        } catch (DateTimeParseException e) {
            return null;
        }
    }

    static String digits(LocalDate day) {
        return DIGITS.format(day);
    }
}
