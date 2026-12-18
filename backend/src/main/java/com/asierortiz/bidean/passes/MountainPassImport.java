package com.asierortiz.bidean.passes;

import com.asierortiz.bidean.feeds.FeedIncidence;
import com.asierortiz.bidean.feeds.FeedIncidencePage;
import com.asierortiz.bidean.feeds.FeedPosition;
import com.asierortiz.bidean.feeds.FeedUnavailableException;
import com.asierortiz.bidean.feeds.IncidenceFeed;
import com.asierortiz.bidean.passes.PassState.ByVehicle;
import com.asierortiz.bidean.shared.KilometrePoint;
import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.towns.Province;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.Comparator;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Reads the latest mountain pass bulletin. Open Data Euskadi lists a day's incidents publisher by
 * publisher, the Traffic Directorate's first and newest first, so the latest bulletin fills the first
 * few pages (85 passes, twenty records a page): reading stops once a whole bulletin has been read and an
 * older one begins. Updates of a pass or two between bulletins are newer still, and kept. Before the
 * day's first bulletin, yesterday's last stands; out of season (none from April to October) there is
 * none, and what is stored goes out of date.
 */
@Component
class MountainPassImport {

    private static final Logger log = LoggerFactory.getLogger(MountainPassImport.class);

    static final String TRAFFIC_DIRECTORATE = "1";
    static final String PASSES = "Puertos de montaña";
    /** A whole bulletin and the start of the one before fit in about seven. */
    static final int MAX_PAGES = 15;

    static final ZoneId BASQUE_TIME = ZoneId.of("Europe/Madrid");

    private final IncidenceFeed feed;
    private final OfficialPasses official;
    private final PassNames names;
    private final JdbcMountainPasses passes;
    private final Clock clock;
    private final Duration requestDelay;
    private final int whole;

    /**
     * @param whole how many reports sharing one time make a whole bulletin: it lists 85 passes, the
     *     updates between bulletins one or two
     */
    MountainPassImport(
            IncidenceFeed feed,
            OfficialPasses official,
            PassNames names,
            JdbcMountainPasses passes,
            Clock clock,
            @Value("${bidean.passes.request-delay:500ms}") Duration requestDelay,
            @Value("${bidean.passes.whole-bulletin:50}") int whole) {
        this.feed = feed;
        this.official = official;
        this.names = names;
        this.passes = passes;
        this.clock = clock;
        this.requestDelay = requestDelay;
        this.whole = whole;
    }

    @Scheduled(
            fixedDelayString = "${bidean.passes.poll-interval}",
            initialDelayString = "${bidean.passes.initial-delay:1m}")
    void refresh() {
        try {
            importLatest();
        } catch (FeedUnavailableException e) {
            log.warn("Mountain passes not refreshed: {}", e.getMessage());
        }
    }

    /** @return how many passes were stored; none when there is no bulletin today or yesterday */
    int importLatest() {
        LocalDate today = LocalDate.now(clock.withZone(BASQUE_TIME));
        for (LocalDate day : List.of(today, today.minusDays(1))) {
            List<FeedIncidence> reports = latest(day);
            if (!reports.isEmpty()) {
                List<MountainPass> merged = merge(reports);
                passes.replace(merged);
                log.info(
                        "Mountain passes: {} from the bulletin of {}, {} not open",
                        merged.size(),
                        reports.stream()
                                .map(FeedIncidence::startedAt)
                                .min(Comparator.naturalOrder())
                                .orElseThrow(),
                        merged.stream()
                                .filter(pass -> pass.worst() != PassState.OPEN)
                                .count());
                return merged.size();
            }
        }
        return 0;
    }

    /** The latest report of each pass on a day, from its latest whole bulletin on; none without one. */
    List<FeedIncidence> latest(LocalDate day) {
        Map<String, FeedIncidence> byPass = new HashMap<>();
        Map<Instant, Integer> perTime = new HashMap<>();
        Instant latestWhole = null;
        for (int page = 1; page <= MAX_PAGES; page++) {
            if (page > 1) {
                pause();
            }
            FeedIncidencePage result = feed.page(day, page);
            boolean past = false;
            for (FeedIncidence report : result.incidences()) {
                if (!TRAFFIC_DIRECTORATE.equals(report.sourceId())) {
                    // The city publishers come after the Traffic Directorate: no bulletin among them.
                    past = true;
                    break;
                }
                Instant at = report.startedAt();
                if (!usable(report) || at == null) {
                    continue;
                }
                if (perTime.merge(at, 1, Integer::sum) == whole && (latestWhole == null || at.isAfter(latestWhole))) {
                    latestWhole = at;
                }
                if (latestWhole != null && at.isBefore(latestWhole)) {
                    past = true;
                }
                byPass.merge(pass(report.road(), report.from(), report), report, MountainPassImport::later);
            }
            if (past || page >= result.totalPages()) {
                break;
            }
        }
        if (latestWhole == null) {
            return List.of();
        }
        Instant from = latestWhole;
        return byPass.values().stream()
                .filter(report ->
                        report.startedAt() != null && !report.startedAt().isBefore(from))
                .toList();
    }

    /** One pass per name and road: the bulletin lists some once per direction. */
    List<MountainPass> merge(List<FeedIncidence> reports) {
        Map<String, MountainPass> byId = new LinkedHashMap<>();
        reports.stream()
                .sorted(Comparator.comparing((FeedIncidence report) -> String.valueOf(report.road()))
                        .thenComparing(report -> position(report)))
                .map(this::pass)
                .forEach(pass -> byId.merge(pass.id(), pass, MountainPass::merge));
        return List.copyOf(byId.values());
    }

    private MountainPass pass(FeedIncidence report) {
        FeedPosition position = report.position();
        double longitude = position == null ? 0 : position.x();
        double latitude = position == null ? 0 : position.y();
        String road = report.road() == null ? null : report.road().value();
        // The pass by its own name and place, as the Traffic Directorate lists it; one it does not list
        // goes by the nearest pass OpenStreetMap names, where the bulletin places it.
        Optional<OfficialPasses.Pass> listed = road == null
                ? Optional.empty()
                : official.of(road, report.from() == null ? 0 : report.from().km(), longitude, latitude);
        String name = listed.map(OfficialPasses.Pass::name)
                .or(() -> names.near(longitude, latitude))
                .orElse(null);
        boolean placed = listed.map(OfficialPasses.Pass::placed).orElse(true);
        Double placedLongitude = listed.map(OfficialPasses.Pass::longitude).orElse(longitude);
        Double placedLatitude = listed.map(OfficialPasses.Pass::latitude).orElse(latitude);
        String level = report.level() == null ? "" : report.level();
        ByVehicle states = ByVehicle.parse(level);
        return new MountainPass(
                (road == null ? "" : road) + "/" + (name != null ? name : position(report)),
                name,
                road,
                Province.parse(report.province()).orElse(null),
                meaningful(report.direction(), "NO DISPONIBLE"),
                meaningful(report.cause(), "Desconocida"),
                states.cars(),
                states.lorries(),
                states.articulated(),
                level,
                report.startedAt() == null ? Instant.EPOCH : report.startedAt(),
                placed ? placedLongitude : null,
                placed ? placedLatitude : null);
    }

    private static boolean usable(FeedIncidence report) {
        FeedPosition position = report.position();
        return PASSES.equalsIgnoreCase(report.rawType())
                && report.level() != null
                && position != null
                && position.srid() == FeedPosition.WGS84;
    }

    /**
     * What tells one pass's reports from another's: its road, its kilometre and its position. The
     * position alone does not: the bulletin gives Barezi the position of Sollube, on the same road,
     * and the pass of Elgeta one position for the road on either side of it, the BI-2632 and the
     * GI-2632.
     */
    private static String pass(@Nullable RoadCode road, @Nullable KilometrePoint km, FeedIncidence report) {
        return (road == null ? "" : road.value()) + "/" + (km == null ? "" : km.km()) + "@" + position(report);
    }

    private static String position(FeedIncidence report) {
        FeedPosition position = report.position();
        return position == null ? "" : String.format(Locale.ROOT, "%.4f,%.4f", position.x(), position.y());
    }

    private static FeedIncidence later(FeedIncidence kept, FeedIncidence other) {
        return other.startedAt() != null
                        && kept.startedAt() != null
                        && other.startedAt().isAfter(kept.startedAt())
                ? other
                : kept;
    }

    private static @Nullable String meaningful(@Nullable String value, String placeholder) {
        return value == null || value.equalsIgnoreCase(placeholder) ? null : value;
    }

    private void pause() {
        if (requestDelay.isZero()) {
            return;
        }
        try {
            Thread.sleep(requestDelay);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new FeedUnavailableException("Interrupted while reading the mountain pass bulletin", e);
        }
    }
}
