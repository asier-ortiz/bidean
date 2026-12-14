package com.asierortiz.bidean.incidents;

import static org.assertj.core.api.Assertions.assertThat;

import com.asierortiz.bidean.history.TownLocation;
import com.asierortiz.bidean.incidents.Destinations.Place;
import com.asierortiz.bidean.incidents.Destinations.Way;
import com.asierortiz.bidean.shared.TravelDirection;
import java.util.List;
import org.junit.jupiter.api.Test;

/** The destinations as the live feed spells them, from snapshots of December 2026. */
class DestinationsTests {

    static final Destinations DESTINATIONS = Destinations.of(List.of(
            new TownLocation("Bilbao", -2.935, 43.257),
            new TownLocation("Irun", -1.790, 43.338),
            new TownLocation("Donostia / San Sebastián", -1.975, 43.308),
            new TownLocation("Vitoria-Gasteiz", -2.672, 42.850),
            new TownLocation("Eibar", -2.471, 43.184),
            new TownLocation("Berango", -2.996, 43.360),
            new TownLocation("Loiu", -2.940, 43.310)));

    @Test
    void readsBothWaysAndKilometreDirectionsOutright() {
        assertThat(DESTINATIONS.read("AMBOS")).contains(new Way(TravelDirection.BOTH));
        assertThat(DESTINATIONS.read("Ambos sentidos")).contains(new Way(TravelDirection.BOTH));
        assertThat(DESTINATIONS.read("ASCENDENTE-DONOSTIA")).contains(new Way(TravelDirection.INCREASING));
        assertThat(DESTINATIONS.read("DESCENDENTE")).contains(new Way(TravelDirection.DECREASING));
    }

    @Test
    void placesATownHoweverItIsSpelt() {
        for (String irun : List.of("IRÚN", "Irun", "IRUN")) {
            assertThat(place(irun)).isEqualTo("IRUN");
        }
        assertThat(place("BILBO")).isEqualTo("BILBO");
        assertThat(DESTINATIONS.read("BILBO")).get().isInstanceOf(Place.class);
        assertThat(place("DONOSTIA/SAN SEBASTIÁN")).isEqualTo("DONOSTIA SAN SEBASTIAN");
        assertThat(place("DONOSTIA")).isEqualTo("DONOSTIA");
        assertThat(place("GASTEIZ")).isEqualTo("GASTEIZ");
        assertThat(place("VITORIA-GASTEIZ")).isEqualTo("VITORIA GASTEIZ");
    }

    @Test
    void headsForTheDestinationOrElseThePlaceOnTheWay() {
        assertThat(place("EIBAR (POR MALTZAGA)")).isEqualTo("EIBAR");
        assertThat(place("KURTXES(BERANGO)")).isEqualTo("BERANGO");
        assertThat(place("AEROPUERTO DE LOIU")).isEqualTo("AEROPUERTO DE LOIU");
    }

    @Test
    void knowsPlacesBeyondTheHistory() {
        assertThat(place("Madrid")).isEqualTo("MADRID");
        assertThat(place("LOGROÑO")).isEqualTo("LOGRONO");
        assertThat(place("IRUÑA")).isEqualTo("IRUNA");
        assertThat(place("KUKULARRA")).isEqualTo("KUKULARRA");
        assertThat(place("BIZKAIA")).isEqualTo("BIZKAIA");
    }

    @Test
    void placesNothingItCannotBeSureOf() {
        assertThat(DESTINATIONS.read(null)).isEmpty();
        assertThat(DESTINATIONS.read("")).isEmpty();
        assertThat(DESTINATIONS.read("ENLACE")).isEmpty();
        assertThat(DESTINATIONS.read("BY-PASS")).isEmpty();
        assertThat(DESTINATIONS.read("MUGA NAVARRA")).isEmpty();
        assertThat(DESTINATIONS.read("MARTUTENE")).isEmpty();
    }

    private static String place(String named) {
        return DESTINATIONS.read(named).map(Place.class::cast).orElseThrow().name();
    }
}
