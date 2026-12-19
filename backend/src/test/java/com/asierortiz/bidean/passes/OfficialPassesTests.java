package com.asierortiz.bidean.passes;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class OfficialPassesTests {

    private final OfficialPasses passes = new OfficialPasses();

    @Test
    void namesTheOnlyPassOfARoadWhateverTheBulletinSaysOfIt() {
        // The BI-3148's, which OpenStreetMap names no pass near, and the A-2622's, which it calls La Tejera.
        assertThat(passes.of("BI-3148", 0, -2.75744, 43.28338))
                .map(OfficialPasses.Pass::name)
                .contains("Morga");
        assertThat(passes.of("A-2622", 0, -2.95708, 42.79394))
                .map(OfficialPasses.Pass::name)
                .contains("Gatzagako mendatea (Puerto de Salinas)");
        // Its kilometre or its position may change in the bulletin: it is still the road's only pass.
        assertThat(passes.of("BI-623", 41, -2.65, 43.11))
                .map(OfficialPasses.Pass::name)
                .contains("Urkiola");
    }

    @Test
    void tellsThePassesOfARoadApartByTheirKilometre() {
        assertThat(passes.of("BI-631", 8.1, -2.90585, 43.26947))
                .map(OfficialPasses.Pass::name)
                .contains("Agirleta/Santo Domingo");
        assertThat(passes.of("BI-631", 8.6, -2.87457, 43.32093))
                .map(OfficialPasses.Pass::name)
                .contains("Artebakarra");
        // Sollube and Barezi come at one position: only the kilometre tells them apart.
        assertThat(passes.of("BI-631", 28, -2.76024, 43.4045))
                .map(OfficialPasses.Pass::name)
                .contains("Sollube");
        assertThat(passes.of("BI-631", 0, -2.76024, 43.4045))
                .map(OfficialPasses.Pass::name)
                .contains("Barezi");
        // Once per direction of the AP-68, under one name.
        assertThat(passes.of("AP-68", 35.8, -2.87328, 42.95671))
                .map(OfficialPasses.Pass::name)
                .contains("Altube");
        assertThat(passes.of("AP-68", 35.8, -2.87355, 42.95619))
                .map(OfficialPasses.Pass::name)
                .contains("Altube");
    }

    @Test
    void tellsApartByTheirPositionTheTwoThatShareEvenTheKilometre() {
        assertThat(passes.of("BI-2224", 0, -2.60715, 43.27245))
                .map(OfficialPasses.Pass::name)
                .contains("Astorkigana");
        assertThat(passes.of("BI-2224", 0, -2.57207, 43.25226))
                .map(OfficialPasses.Pass::name)
                .contains("Gorontzugarai");
    }

    @Test
    void saysWhereAPassIsWhenTheBulletinPlacesItElsewhereAndWhenNothingSays() {
        // Published at the road's km 6, with the kilometres of the Alto de Eizaga.
        assertThat(passes.of("GI-2632", 11, -2.26169, 43.05027))
                .contains(new OfficialPasses.Pass("Eitzaga", true, -2.3102, 43.0863));
        // Published at Iturburu, 32 km from its road, on which OpenStreetMap maps the place it is named after.
        assertThat(passes.of("BI-633", 0, -2.16203, 43.15236))
                .contains(new OfficialPasses.Pass("Iruzubieta", true, -2.5274, 43.2530));
        // Published at Sollube, with no kilometre and no place of its name on its road.
        assertThat(passes.of("BI-631", 0, -2.76024, 43.4045))
                .contains(new OfficialPasses.Pass("Barezi", false, null, null));
        // Most are where the bulletin says.
        assertThat(passes.of("BI-633", 39.3, -2.55292, 43.20058))
                .contains(new OfficialPasses.Pass("Arrangizgana (Trabakua)", true, null, null));
    }

    @Test
    void leavesAloneAPassItDoesNotList() {
        assertThat(passes.of("GI-3000", 0, -2.5, 43.7)).isEmpty();
        // On a road with several, at none of their kilometres and far from them all.
        assertThat(passes.of("BI-631", 15, -2.80, 43.36)).isEmpty();
    }
}
