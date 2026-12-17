package com.asierortiz.bidean.feeds.euskadi;

import static org.assertj.core.api.Assertions.assertThat;

import com.asierortiz.bidean.feeds.FeedIncidence;
import com.asierortiz.bidean.feeds.FeedPosition;
import com.asierortiz.bidean.feeds.euskadi.EuskadiTrafficClient.IncidenceItem;
import com.asierortiz.bidean.shared.IncidentType;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class HttpIncidenceFeedTests {

    @ParameterizedTest(name = "{0} / {1} is {2}")
    @CsvSource(
            nullValues = "null",
            value = {
                "Accidente, Alcance, ACCIDENT",
                "Seguridad vial, Avería, BREAKDOWN",
                "Seguridad vial, Aceite, OBSTRUCTION",
                "Obras, Obras, ROADWORKS",
                "Obra, null, ROADWORKS",
                "Otras incidencias, Otros, OTHER",
                "Puertos de montaña, null, WEATHER",
                "Meteorológica, Nieve / Hielo, WEATHER",
                "Meteorológica, Agua, WEATHER",
            })
    void mapsThePublishedTypesToBideans(String type, String cause, IncidentType expected) {
        assertThat(HttpIncidenceFeed.type(type.toLowerCase(java.util.Locale.ROOT), cause))
                .isEqualTo(expected);
    }

    @Test
    void readsTheLocalStartTimeAsBasqueTime() {
        // The same accident is 23:46:31.000+01:00 in the DATEX feed.
        assertThat(HttpIncidenceFeed.startedAt("2026-12-12T23:46:31")).isEqualTo(Instant.parse("2026-12-12T22:46:31Z"));
        assertThat(HttpIncidenceFeed.startedAt("2026-07-20T10:00:00")).isEqualTo(Instant.parse("2026-07-20T08:00:00Z"));
        assertThat(HttpIncidenceFeed.startedAt("yesterday")).isNull();
    }

    @Test
    void normalisesARecord() {
        FeedIncidence incidence = HttpIncidenceFeed.toIncidence(new IncidenceItem(
                "385805",
                "1",
                "Otras incidencias",
                "Otros",
                "Blanco",
                "AP-68 ",
                "30.0",
                "30.0",
                "BILBAO",
                "Zuia",
                "ARABA",
                "2026-12-12T23:46:31",
                "43.00846",
                "-2.899748"));

        assertThat(incidence.road()).hasToString("AP-68");
        assertThat(incidence.from().km()).isEqualTo(30.0);
        assertThat(incidence.bulletin()).isFalse();
        assertThat(incidence.position()).isEqualTo(new FeedPosition(-2.899748, 43.00846, FeedPosition.WGS84));
    }

    @Test
    void marksTheBulletinsThatAreNotIncidents() {
        IncidenceItem pass = new IncidenceItem(
                "1",
                "1",
                "Puertos de montaña",
                null,
                "T: Abierto C: Abierto A: Abierto",
                "N-240",
                "30",
                null,
                null,
                null,
                null,
                "2026-12-12T07:30:00",
                "0.0",
                "0.0");

        FeedIncidence incidence = HttpIncidenceFeed.toIncidence(pass);

        assertThat(incidence.bulletin()).isTrue();
        assertThat(incidence.position()).isNull();
    }
}
