package com.asierortiz.bidean.towns;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class ProvinceTests {

    @Test
    void goesByItsOfficialNameInAUrlAndIsFoundUnderItsOtherNamesToo() {
        assertThat(Province.ARABA.slug()).isEqualTo("araba-alava");
        assertThat(Province.find("araba-alava")).contains(Province.ARABA);
        assertThat(Province.find("alava")).contains(Province.ARABA);
        assertThat(Province.find("araba")).contains(Province.ARABA);
        assertThat(Province.find("vizcaya")).contains(Province.BIZKAIA);
        assertThat(Province.find("gipuzkoa")).contains(Province.GIPUZKOA);
        assertThat(Province.find("navarra")).isEmpty();
        assertThat(Province.find("BIZKAIA")).isEmpty();
    }

    @Test
    void readsAProvinceAsTheFeedsSpellIt() {
        assertThat(Province.parse("Alava-Araba")).contains(Province.ARABA);
        assertThat(Province.parse("Araba/Álava")).contains(Province.ARABA);
        assertThat(Province.parse("BIZKAIA")).contains(Province.BIZKAIA);
        assertThat(Province.parse("Gipuzkoa")).contains(Province.GIPUZKOA);
        assertThat(Province.parse("Desconocida")).isEmpty();
        assertThat(Province.parse("Navarra")).isEmpty();
        assertThat(Province.parse(null)).isEmpty();
    }
}
