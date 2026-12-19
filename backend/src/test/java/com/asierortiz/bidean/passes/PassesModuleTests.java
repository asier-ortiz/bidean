package com.asierortiz.bidean.passes;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import com.asierortiz.bidean.TestcontainersConfiguration;
import com.asierortiz.bidean.feeds.FeedIncidence;
import com.asierortiz.bidean.feeds.FeedIncidencePage;
import com.asierortiz.bidean.feeds.FeedPosition;
import com.asierortiz.bidean.feeds.IncidenceFeed;
import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.KilometrePoint;
import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.towns.Province;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

@ApplicationModuleTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@TestPropertySource(properties = "bidean.passes.request-delay=0s")
class PassesModuleTests {

    static final LocalDate TODAY = LocalDate.now(ZoneId.of("Europe/Madrid"));

    @MockitoBean
    IncidenceFeed feed;

    @Autowired
    MountainPassImport passImport;

    @Autowired
    JdbcMountainPasses passes;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    MockMvcTester mvc;

    /** The time of today's latest whole bulletin. */
    final Instant bulletin = Instant.now().minus(Duration.ofHours(2)).truncatedTo(ChronoUnit.SECONDS);

    int ids = 1000;

    static final String OPEN = "T: Abierto C: Abierto A: Abierto";

    @BeforeEach
    void startEmpty() {
        jdbc.sql("DELETE FROM mountain_pass").update();
        given(feed.page(any(), anyInt())).willReturn(new FeedIncidencePage(1, List.of()));
    }

    @Test
    void readsTheLatestBulletinWithTheUpdatesSinceAndNamesThePasses() {
        List<FeedIncidence> first = new ArrayList<>();
        // A quarter of an hour after the bulletin, chains at Urkiola.
        first.add(pass(
                "BI-623",
                "VITORIA-GASTEIZ",
                -2.64611,
                43.10103,
                "T: Cadenas C: Cerrado A: Cerrado",
                bulletin.plusSeconds(900)));
        first.add(pass(
                "BI-623",
                "VITORIA-GASTEIZ",
                -2.64611,
                43.10103,
                "T: Precaución C: Precaución A: Precaución",
                bulletin));
        // Altube, once per direction of the AP-68.
        first.add(pass("AP-68", "ZARAGOZA", -2.87328, 42.95671, "T: Precaución C: Precaución A: Precaución", bulletin));
        first.add(pass("AP-68", "BILBAO", -2.87355, 42.95619, "T: Abierto C: Abierto A: Abierto", bulletin));
        first.add(pass("BI-3148", "MORGA", -2.75744, 43.28338, "T: Cerrado C: Cerrado A: Cerrado", bulletin));
        first.addAll(openPassesAt(bulletin, 55));
        List<FeedIncidence> second = List.of(
                // The bulletin before: older, and not read past.
                pass(
                        "BI-3148",
                        "MORGA",
                        -2.75744,
                        43.28338,
                        "T: Abierto C: Abierto A: Abierto",
                        bulletin.minusSeconds(7200)));
        given(feed.page(TODAY, 1)).willReturn(new FeedIncidencePage(3, first));
        given(feed.page(TODAY, 2)).willReturn(new FeedIncidencePage(3, second));

        assertThat(passImport.importLatest()).isEqualTo(58);

        verify(feed, never()).page(eq(TODAY), eq(3));
        List<MountainPass> stored = passes.reportedSince(Instant.EPOCH, null);
        assertThat(stored.subList(0, 3))
                .extracting(MountainPass::name, MountainPass::road, MountainPass::worst)
                .containsExactly(
                        org.assertj.core.groups.Tuple.tuple("Morga", "BI-3148", PassState.CLOSED),
                        org.assertj.core.groups.Tuple.tuple("Urkiola", "BI-623", PassState.CLOSED),
                        org.assertj.core.groups.Tuple.tuple("Altube", "AP-68", PassState.CAUTION));
        MountainPass urkiola = stored.get(1);
        assertThat(urkiola.cars()).isEqualTo(PassState.CHAINS);
        assertThat(urkiola.reportedAt()).isEqualTo(bulletin.plusSeconds(900));
        // Merged from both directions: no single destination.
        assertThat(stored.get(2).direction()).isNull();
        assertThat(stored.getFirst().direction()).isEqualTo("MORGA");
        assertThat(stored.getFirst().province()).isEqualTo(Province.BIZKAIA);
    }

    @Test
    void placesAPassWhereItIsWhenTheBulletinGivesItAnotherPassesPosition() {
        List<FeedIncidence> page = new ArrayList<>();
        // The three the bulletin places at Iturburu, above Bidania: Iturburu itself, with no kilometre,
        // Bidania, at km 5 of the same road, and Iruzubieta, a pass of the BI-633, in Bizkaia.
        page.add(pass("GI-2634", null, "NO DISPONIBLE", -2.16166, 43.15241, OPEN, bulletin));
        page.add(pass("GI-2634", 5.0, "ELGOIBAR", -2.16201, 43.15233, OPEN, bulletin));
        page.add(pass("BI-633", null, "ELGOIBAR", -2.16203, 43.15236, OPEN, bulletin));
        page.add(pass("BI-631", 28.0, "BERMEO", -2.76024, 43.4045, OPEN, bulletin));
        page.add(pass("BI-631", null, "BERMEO", -2.76024, 43.4045, OPEN, bulletin));
        page.addAll(openPassesAt(bulletin, 55));
        given(feed.page(TODAY, 1)).willReturn(new FeedIncidencePage(1, page));
        passImport.importLatest();

        assertThat(mvc.get().uri("/api/v1/passes?road=gi-2634"))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat().extractingPath("$[*].name").isEqualTo(List.of("Bidania", "Iturburu"));
                    // Bidania where OpenStreetMap maps it, by the post of its kilometre; Iturburu as published.
                    json.assertThat().extractingPath("$[0].latitude").isEqualTo(43.1255);
                    json.assertThat().extractingPath("$[0].longitude").isEqualTo(-2.1572);
                    json.assertThat().extractingPath("$[1].latitude").isEqualTo(43.15241);
                });
        // Sollube and Barezi come at one position, on one road: two passes all the same. Nothing says
        // where Barezi is: it has its name and its state, and no place.
        assertThat(mvc.get().uri("/api/v1/passes?road=bi-631"))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat().extractingPath("$[*].name").isEqualTo(List.of("Barezi", "Sollube"));
                    json.assertThat().extractingPath("$[0].latitude").isNull();
                    json.assertThat().extractingPath("$[0].longitude").isNull();
                    json.assertThat().extractingPath("$[0].province").isEqualTo("BIZKAIA");
                    json.assertThat().extractingPath("$[0].cars").isEqualTo("OPEN");
                    json.assertThat().extractingPath("$[1].latitude").isEqualTo(43.4045);
                });
        // Iruzubieta is where OpenStreetMap maps the place of its name, on its own road in Bizkaia.
        assertThat(mvc.get().uri("/api/v1/passes?road=bi-633"))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat().extractingPath("$[*].name").isEqualTo(List.of("Iruzubieta"));
                    json.assertThat().extractingPath("$[0].latitude").isEqualTo(43.253);
                    json.assertThat().extractingPath("$[0].longitude").isEqualTo(-2.5274);
                    json.assertThat().extractingPath("$[0].province").isEqualTo("BIZKAIA");
                    json.assertThat().extractingPath("$[0].cars").isEqualTo("OPEN");
                });
    }

    @Test
    void standsByYesterdaysLastBulletinBeforeTodaysFirst() {
        given(feed.page(TODAY, 1)).willReturn(new FeedIncidencePage(1, List.of(works())));
        List<FeedIncidence> yesterday = new ArrayList<>(openPassesAt(bulletin.minus(Duration.ofHours(10)), 60));
        given(feed.page(TODAY.minusDays(1), 1)).willReturn(new FeedIncidencePage(1, yesterday));

        assertThat(passImport.importLatest()).isEqualTo(60);
    }

    @Test
    void storesNothingOutOfSeason() {
        given(feed.page(any(), eq(1))).willReturn(new FeedIncidencePage(1, List.of(works())));

        assertThat(passImport.importLatest()).isZero();
    }

    @Test
    void servesThePassesOfALatestBulletinThatIsNotOutOfDate() {
        List<FeedIncidence> page = new ArrayList<>();
        page.add(pass("BI-623", "VITORIA-GASTEIZ", -2.64611, 43.10103, "T: Cadenas C: Cerrado A: Cerrado", bulletin));
        page.addAll(openPassesAt(bulletin, 55));
        given(feed.page(TODAY, 1)).willReturn(new FeedIncidencePage(1, page));
        passImport.importLatest();

        assertThat(mvc.get().uri("/api/v1/passes?road=bi623"))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat().extractingPath("$[*].name").isEqualTo(List.of("Urkiola"));
                    json.assertThat().extractingPath("$[0].cars").isEqualTo("CHAINS");
                    json.assertThat().extractingPath("$[0].lorries").isEqualTo("CLOSED");
                    json.assertThat().extractingPath("$[0].level").isEqualTo("T: Cadenas C: Cerrado A: Cerrado");
                });

        // A bulletin two days old says nothing of the passes now.
        jdbc.sql("UPDATE mountain_pass SET reported_at = reported_at - interval '2 days'")
                .update();

        assertThat(mvc.get().uri("/api/v1/passes")).hasStatusOk().bodyJson().isEqualTo("[]");
    }

    /** Open passes out at sea, where nothing is named, to make a bulletin whole. */
    private List<FeedIncidence> openPassesAt(Instant at, int count) {
        List<FeedIncidence> open = new ArrayList<>();
        for (int i = 0; i < count; i++) {
            open.add(pass(
                    "GI-" + (3000 + i),
                    "NO DISPONIBLE",
                    -2.5 + i * 0.01,
                    43.7,
                    "T: Abierto C: Abierto A: Abierto",
                    at));
        }
        return open;
    }

    private FeedIncidence pass(
            String road, String direction, double longitude, double latitude, String level, Instant at) {
        return pass(road, null, direction, longitude, latitude, level, at);
    }

    private FeedIncidence pass(
            String road,
            @Nullable Double km,
            String direction,
            double longitude,
            double latitude,
            String level,
            Instant at) {
        return new FeedIncidence(
                "1",
                String.valueOf(ids++),
                IncidentType.WEATHER,
                "Puertos de montaña",
                "Desconocida",
                level,
                true,
                RoadCode.valueOf(road),
                km == null ? null : new KilometrePoint(km),
                null,
                direction,
                null,
                road.startsWith("GI") ? "Gipuzkoa" : "Bizkaia",
                at,
                new FeedPosition(longitude, latitude, FeedPosition.WGS84));
    }

    private FeedIncidence works() {
        return new FeedIncidence(
                "1",
                String.valueOf(ids++),
                IncidentType.ROADWORKS,
                "Obras",
                "Obras",
                "Blanco",
                false,
                RoadCode.valueOf("A-1"),
                null,
                null,
                null,
                null,
                "Araba",
                bulletin,
                null);
    }
}
