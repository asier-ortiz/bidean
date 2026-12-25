package com.asierortiz.bidean.alerts;

import static org.assertj.core.api.Assertions.assertThat;

import com.asierortiz.bidean.incidents.IncidentOpened;
import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.shared.TravelDirection;
import java.time.Instant;
import java.time.ZoneId;
import java.time.ZonedDateTime;
import org.jspecify.annotations.Nullable;
import org.junit.jupiter.api.Test;

class AlertMessagesTests {

    /** A quarter to eight on a December morning, in the Basque Country. */
    static final ZonedDateTime NOW = ZonedDateTime.of(2026, 12, 14, 7, 45, 0, 0, ZoneId.of("Europe/Madrid"));

    @Test
    void saysWhereWhichWayAndSinceWhen() {
        IncidentOpened accident = at(30.0, null, "Bilbao", "Zarautz", "2026-12-14T06:12:00Z");

        assertThat(AlertMessages.where("es", accident, NOW))
                .isEqualTo("Zarautz, km 30 · sentido Bilbao · desde las 07:12");
        assertThat(AlertMessages.where("eu", accident, NOW)).isEqualTo("Zarautz, km 30 · Bilbao aldera · 07:12etatik");
        assertThat(AlertMessages.where("en", accident, NOW)).isEqualTo("Zarautz, km 30 · towards Bilbao · since 07:12");
    }

    @Test
    void leavesOutWhatIsNotKnown() {
        assertThat(AlertMessages.where("es", at(30.0, null, null, null, "2026-12-14T06:12:00Z"), NOW))
                .isEqualTo("km 30 · desde las 07:12");
        assertThat(AlertMessages.where("es", at(null, null, "Bilbao", "Zarautz", "2026-12-14T06:12:00Z"), NOW))
                .isEqualTo("Zarautz · sentido Bilbao · desde las 07:12");
        // Neither a kilometre, a town nor a destination, and from another day: nothing to say.
        assertThat(AlertMessages.where("es", at(null, null, null, null, "2026-12-11T06:12:00Z"), NOW))
                .isEmpty();
    }

    @Test
    void givesTheHourOnlyOfWhatBeganToday() {
        // A road closed since Friday says so on its page: the hour alone would read as this morning's.
        assertThat(AlertMessages.where("es", at(30.0, null, null, "Zarautz", "2026-12-11T06:12:00Z"), NOW))
                .isEqualTo("Zarautz, km 30");
        // Ten to midnight yesterday, Basque time, is not today though it is in UTC.
        assertThat(AlertMessages.where("es", at(30.0, null, null, null, "2026-12-13T22:50:00Z"), NOW))
                .isEqualTo("km 30");
        // Spanish tells one o'clock in the singular, and so does Basque.
        assertThat(AlertMessages.where("es", at(30.0, null, null, null, "2026-12-14T00:05:00Z"), NOW))
                .isEqualTo("km 30 · desde la 01:05");
        assertThat(AlertMessages.where("eu", at(30.0, null, null, null, "2026-12-14T00:05:00Z"), NOW))
                .isEqualTo("km 30 · 01:05etik");
    }

    @Test
    void writesAStretchAndItsDecimalsAsEachLanguageDoes() {
        IncidentOpened works = at(22.5, 19.0, null, null, "2026-12-11T06:12:00Z");

        assertThat(AlertMessages.where("es", works, NOW)).isEqualTo("km 19–22,5");
        assertThat(AlertMessages.where("eu", works, NOW)).isEqualTo("km 19–22,5");
        assertThat(AlertMessages.where("en", works, NOW)).isEqualTo("km 19–22.5");
    }

    @Test
    void saysThatItIsOnAJunctionAndThatItConcernsBothWays() {
        IncidentOpened onAJunction = new IncidentOpened(
                "GUID_1",
                IncidentType.ACCIDENT,
                RoadCode.valueOf("GI-20"),
                10.0,
                null,
                "AMBOS",
                TravelDirection.BOTH,
                Instant.parse("2026-12-11T06:12:00Z"),
                "congested",
                true,
                "AMBOS",
                "Donostia/San Sebastián");

        assertThat(AlertMessages.where("es", onAJunction, NOW))
                .isEqualTo("Donostia/San Sebastián, enlace del km 10 · ambos sentidos");
        assertThat(AlertMessages.where("eu", onAJunction, NOW))
                .isEqualTo("Donostia/San Sebastián, 10. km-ko lotunea · bi noranzkoetan");
        assertThat(AlertMessages.where("en", onAJunction, NOW))
                .isEqualTo("Donostia/San Sebastián, junction at km 10 · both directions");
    }

    @Test
    void writesPlaceNamesPublishedInCapitalsInTitleCase() {
        // The same names, written the same way, as the web's own test of them (core/incidents.spec.ts).
        assertThat(AlertMessages.placeName("VITORIA-GASTEIZ")).isEqualTo("Vitoria-Gasteiz");
        assertThat(AlertMessages.placeName("MALABRIGO (POR ZALLA)")).isEqualTo("Malabrigo (por Zalla)");
        assertThat(AlertMessages.placeName("KURTXES(BERANGO)")).isEqualTo("Kurtxes (Berango)");
        assertThat(AlertMessages.placeName("Kurtxes(Berango)")).isEqualTo("Kurtxes (Berango)");
        assertThat(AlertMessages.placeName("Donostia-San Sebastián")).isEqualTo("Donostia-San Sebastián");
        assertThat(AlertMessages.placeName("Donostia/San Sebastián")).isEqualTo("Donostia/San Sebastián");
        assertThat(AlertMessages.placeName("Desconocida")).isNull();
        assertThat(AlertMessages.placeName("  ")).isNull();
        assertThat(AlertMessages.placeName(null)).isNull();
        // A destination that is no municipality reaches the notification as the feed wrote it.
        assertThat(AlertMessages.where("es", at(30.0, null, "MADRID", null, "2026-12-11T06:12:00Z"), NOW))
                .isEqualTo("km 30 · sentido Madrid");
    }

    @Test
    void countsWhatIsLeftInOneNotification() {
        assertThat(AlertMessages.more("es", 1)).isEqualTo("Tus carreteras: 1 incidencia más");
        assertThat(AlertMessages.more("es", 4)).isEqualTo("Tus carreteras: 4 incidencias más");
        assertThat(AlertMessages.more("eu", 1)).isEqualTo("Zure errepideak: beste gorabehera bat");
        assertThat(AlertMessages.more("eu", 4)).isEqualTo("Zure errepideak: beste 4 gorabehera");
        assertThat(AlertMessages.more("en", 1)).isEqualTo("Your roads: 1 more incident");
        assertThat(AlertMessages.more("en", 4)).isEqualTo("Your roads: 4 more incidents");
    }

    @Test
    void opensTheRoadsPageOnTheIncidentItself() {
        assertThat(AlertMessages.incidentUrl("es", "AP-68", "GUID_823563"))
                .isEqualTo("/es/carretera/ap-68#incident-GUID_823563");
        assertThat(AlertMessages.incidentUrl("eu", "N-I", "GUID_1")).isEqualTo("/eu/errepidea/n-i#incident-GUID_1");
        assertThat(AlertMessages.incidentUrl("en", "A-8", "GUID_2")).isEqualTo("/en/road/a-8#incident-GUID_2");
    }

    /** An accident on the AP-8, towards a place and in a town, begun at a given moment. */
    private static IncidentOpened at(
            @Nullable Double kmFrom,
            @Nullable Double kmTo,
            @Nullable String towards,
            @Nullable String town,
            String began) {
        return new IncidentOpened(
                "GUID_1",
                IncidentType.ACCIDENT,
                RoadCode.valueOf("AP-8"),
                kmFrom,
                kmTo,
                towards,
                towards == null ? TravelDirection.UNKNOWN : TravelDirection.DECREASING,
                Instant.parse(began),
                "congested",
                false,
                towards,
                town);
    }
}
