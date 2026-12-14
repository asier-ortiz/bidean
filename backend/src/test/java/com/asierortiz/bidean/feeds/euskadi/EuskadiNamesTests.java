package com.asierortiz.bidean.feeds.euskadi;

import static org.assertj.core.api.Assertions.assertThat;

import com.asierortiz.bidean.shared.KilometrePoint;
import com.asierortiz.bidean.shared.RoadCode;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class EuskadiNamesTests {

    @ParameterizedTest(name = "{0} at km {1} is the {2}")
    @CsvSource({
        // Álava (Vitoria-Gasteiz) and the Etxegarate pass, on either side of Gipuzkoa's border.
        "N-I, 353, A-1",
        "N-1, 403.9, A-1",
        "N-1, 405.8, N-1",
        // Irun and Galdakao on the toll motorway, then Basauri on the A-8.
        "A-8, 0, AP-8",
        "A-8, 105.7, AP-8",
        "A-8, 110.5, A-8",
        "AP-68, 30, AP-68",
    })
    void callsTheUpgradedStretchesByTheirCurrentCode(String published, double km, String current) {
        assertThat(EuskadiNames.road(published, new KilometrePoint(km))).isEqualTo(RoadCode.valueOf(current));
    }

    @Test
    void keepsThePublishedCodeWhenTheKilometreIsUnknown() {
        assertThat(EuskadiNames.road("N-1", null)).isEqualTo(RoadCode.valueOf("N-1"));
        assertThat(EuskadiNames.road("not a road", new KilometrePoint(1))).isNull();
    }

    @Test
    void namesMunicipalitiesAsTheyAreCalledToday() {
        assertThat(EuskadiNames.municipality("Etxebarri, Ant S. Esteban-Etxebarri D. E."))
                .isEqualTo("Etxebarri");
        assertThat(EuskadiNames.municipality(" Mungia ")).isEqualTo("Mungia");
        assertThat(EuskadiNames.municipality(" ")).isNull();
    }
}
