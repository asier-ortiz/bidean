package com.asierortiz.bidean.weather;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import com.asierortiz.bidean.TestcontainersConfiguration;
import com.asierortiz.bidean.feeds.FeedWarningForecast;
import com.asierortiz.bidean.feeds.FeedWarningForecast.Item;
import com.asierortiz.bidean.feeds.WeatherWarningFeed;
import com.asierortiz.bidean.towns.Province;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

@ApplicationModuleTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class WeatherModuleTests {

    static final LocalDate TODAY = LocalDate.now(ZoneId.of("Europe/Madrid"));
    static final Instant ISSUED = Instant.now().minusSeconds(3600);

    static final String SNOW = "Alerta Naranja por nieve desde las 06 hasta las 18 hora local. La cota bajará a 400 m.";
    static final String GALE = "Aviso Amarillo por riesgo marítimo-costero: Galerna desde las 18 hasta las 21.";

    @MockitoBean
    WeatherWarningFeed feed;

    @Autowired
    WeatherWarningImport warningImport;

    @Autowired
    JdbcWeatherWarnings warnings;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    MockMvcTester mvc;

    @BeforeEach
    void startEmpty() {
        jdbc.sql("DELETE FROM weather_warning").update();
        jdbc.sql("DELETE FROM weather_warning_reading").update();
        given(feed.configured()).willReturn(true);
        given(feed.issuedOn(any())).willReturn(List.of());
    }

    @Test
    void keepsTheWarningsThatMatterOnTheRoadEachAtItsOwnLevel() {
        List<FeedWarningForecast> issued = new ArrayList<>(greenEverywhere(TODAY));
        // Orange for the zone's day: the snow is, and the sea, which no road crosses, is yellow.
        issued.add(new FeedWarningForecast(
                "BIZKAIA_INTERIOR",
                TODAY,
                ISSUED,
                "ORANGE",
                List.of(
                        new Item("SNOW", SNOW, "Alerta Laranja elurragatik."),
                        new Item("SEA_COAST_RISK_GALE", GALE, null))));
        // Orange for the sea, and yellow for the frost: the frost is not orange for that.
        issued.add(new FeedWarningForecast(
                "GIPUZKOA_COAST",
                TODAY.plusDays(1),
                ISSUED,
                "ORANGE",
                List.of(
                        new Item("SEA_COAST_RISK_IMPACT_ON_COAST", "Alerta Naranja por riesgo marítimo-costero.", null),
                        new Item("LOW_TEMPERATURES_FROST", "Aviso Amarillo por temperaturas bajas: heladas.", null))));
        // Heat and the risk of fires are not the road's.
        issued.add(new FeedWarningForecast(
                "CORE",
                TODAY,
                ISSUED,
                "YELLOW",
                List.of(new Item("FOREST_FIRE_RISK", "Aviso Amarillo por incendios.", null))));
        given(feed.issuedOn(TODAY)).willReturn(issued);

        assertThat(warningImport.importLatest()).isEqualTo(2);

        assertThat(mvc.get().uri("/api/v1/weather/warnings"))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat().extractingPath("$.readAt").isNotNull();
                    json.assertThat().extractingPath("$.warnings.length()").isEqualTo(2);
                    // The most serious first.
                    json.assertThat().extractingPath("$.warnings[0].zone").isEqualTo("BIZKAIA_INTERIOR");
                    json.assertThat().extractingPath("$.warnings[0].province").isEqualTo("BIZKAIA");
                    json.assertThat().extractingPath("$.warnings[0].severity").isEqualTo("ORANGE");
                    json.assertThat().extractingPath("$.warnings[0].cause").isEqualTo("SNOW");
                    json.assertThat().extractingPath("$.warnings[0].day").isEqualTo(TODAY.toString());
                    json.assertThat().extractingPath("$.warnings[0].spanish").isEqualTo(SNOW);
                    json.assertThat().extractingPath("$.warnings[0].basque").isEqualTo("Alerta Laranja elurragatik.");
                    json.assertThat().extractingPath("$.warnings[1].zone").isEqualTo("GIPUZKOA_COAST");
                    json.assertThat().extractingPath("$.warnings[1].severity").isEqualTo("YELLOW");
                    json.assertThat().extractingPath("$.warnings[1].cause").isEqualTo("FROST");
                    json.assertThat()
                            .extractingPath("$.warnings[1].day")
                            .isEqualTo(TODAY.plusDays(1).toString());
                });
        assertThat(warnings.from(TODAY))
                .extracting(WeatherWarning::province)
                .containsExactly(Province.BIZKAIA, Province.GIPUZKOA);
    }

    @Test
    void standsByYesterdaysIssueForTheZonesNotHeardOfToday() {
        // This morning only Bizkaia's interior has been issued; the rest stand as yesterday left them.
        given(feed.issuedOn(TODAY))
                .willReturn(List.of(new FeedWarningForecast("BIZKAIA_INTERIOR", TODAY, ISSUED, "GREEN", List.of())));
        given(feed.issuedOn(TODAY.minusDays(1)))
                .willReturn(List.of(
                        // Lifted this morning: what today's issue says of the zone is what counts.
                        new FeedWarningForecast(
                                "BIZKAIA_INTERIOR",
                                TODAY,
                                ISSUED,
                                "YELLOW",
                                List.of(new Item("SNOW", "Aviso Amarillo por nieve.", null))),
                        // Yesterday itself is over.
                        new FeedWarningForecast(
                                "TRANSITION",
                                TODAY.minusDays(1),
                                ISSUED,
                                "YELLOW",
                                List.of(new Item("SNOW", "Aviso Amarillo por nieve.", null))),
                        new FeedWarningForecast(
                                "TRANSITION",
                                TODAY,
                                ISSUED,
                                "YELLOW",
                                List.of(new Item("SNOW", "Aviso Amarillo por nieve.", null)))));

        assertThat(warningImport.importLatest()).isEqualTo(1);

        assertThat(warnings.from(TODAY))
                .extracting(WeatherWarning::zone, WeatherWarning::day)
                .containsExactly(org.assertj.core.groups.Tuple.tuple(WarningZone.TRANSITION, TODAY));
    }

    @Test
    void takesTheTwoKindsOfWindForOneAtTheMoreSeriousLevel() {
        List<FeedWarningForecast> issued = new ArrayList<>(greenEverywhere(TODAY));
        issued.add(new FeedWarningForecast(
                "TRANSITION",
                TODAY,
                ISSUED,
                "ORANGE",
                List.of(
                        new Item("WIND_ON_NOT_EXPOSED_ZONES", "Aviso Amarillo por viento en zonas no expuestas.", null),
                        new Item("WIND_ON_EXPOSED_ZONES", "Alerta Naranja por viento en zonas expuestas.", null))));
        given(feed.issuedOn(TODAY)).willReturn(issued);

        warningImport.importLatest();

        assertThat(warnings.from(TODAY))
                .extracting(WeatherWarning::cause, WeatherWarning::severity, WeatherWarning::spanish)
                .containsExactly(org.assertj.core.groups.Tuple.tuple(
                        WarningCause.WIND, WarningSeverity.ORANGE, "Alerta Naranja por viento en zonas expuestas."));
    }

    @Test
    void saysNothingOfTheWeatherWhileNoKeyHasBeenGiven() {
        given(feed.configured()).willReturn(false);

        warningImport.refresh();

        verify(feed, never()).issuedOn(any());
        assertThat(mvc.get().uri("/api/v1/weather/warnings"))
                .hasStatusOk()
                .bodyJson()
                .isEqualTo("{\"readAt\": null, \"warnings\": []}");
    }

    @Test
    void tellsNoWarningsFromNotKnowing() {
        given(feed.issuedOn(TODAY)).willReturn(greenEverywhere(TODAY));
        warningImport.importLatest();

        // Read a moment ago, and Euskalmet warns of nothing.
        assertThat(mvc.get().uri("/api/v1/weather/warnings"))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat().extractingPath("$.readAt").isNotNull();
                    json.assertThat().extractingPath("$.warnings.length()").isEqualTo(0);
                });

        // Not read for four hours: a warning lifted since would be worse than none, so nothing is known.
        jdbc.sql("UPDATE weather_warning_reading SET read_at = read_at - interval '4 hours'")
                .update();
        assertThat(mvc.get().uri("/api/v1/weather/warnings"))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$.readAt")
                .isNull();
    }

    private static List<FeedWarningForecast> greenEverywhere(LocalDate day) {
        return java.util.Arrays.stream(WarningZone.values())
                .map(zone -> new FeedWarningForecast(zone.name(), day, ISSUED, "GREEN", List.of()))
                .toList();
    }
}
