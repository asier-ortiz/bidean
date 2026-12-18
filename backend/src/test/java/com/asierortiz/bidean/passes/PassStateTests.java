package com.asierortiz.bidean.passes;

import static org.assertj.core.api.Assertions.assertThat;

import com.asierortiz.bidean.passes.PassState.ByVehicle;
import org.junit.jupiter.api.Test;

class PassStateTests {

    @Test
    void readsWhatEachClassOfVehicleMayDo() {
        // As published on 18 Jan 2023, when it snowed on the passes.
        assertThat(ByVehicle.parse("T: Cadenas C: Cerrado A: Cerrado"))
                .isEqualTo(new ByVehicle(PassState.CHAINS, PassState.CLOSED, PassState.CLOSED));
        assertThat(ByVehicle.parse("T: Precaución C: Cerrado A: Cerrado"))
                .isEqualTo(new ByVehicle(PassState.CAUTION, PassState.CLOSED, PassState.CLOSED));
        assertThat(ByVehicle.parse("T: Abierto C: Abierto A: Abierto"))
                .isEqualTo(new ByVehicle(PassState.OPEN, PassState.OPEN, PassState.OPEN));
    }

    @Test
    void keepsWordsItDoesNotKnowAsUnknown() {
        assertThat(ByVehicle.parse("T: Restringido C: Abierto"))
                .isEqualTo(new ByVehicle(PassState.UNKNOWN, PassState.OPEN, PassState.UNKNOWN));
        assertThat(ByVehicle.parse(""))
                .isEqualTo(new ByVehicle(PassState.UNKNOWN, PassState.UNKNOWN, PassState.UNKNOWN));
    }

    @Test
    void takesTheMoreRestrictiveOfTwoStates() {
        assertThat(PassState.CHAINS.worse(PassState.CLOSED)).isEqualTo(PassState.CLOSED);
        assertThat(PassState.CAUTION.worse(PassState.OPEN)).isEqualTo(PassState.CAUTION);
        assertThat(PassState.UNKNOWN.worse(PassState.OPEN)).isEqualTo(PassState.OPEN);
        assertThat(PassState.CHAINS.worse(PassState.UNKNOWN)).isEqualTo(PassState.CHAINS);
    }

    @Test
    void readsTheProvinceAsTheBulletinSpellsIt() {
        assertThat(PassProvince.parse("Alava-Araba")).isEqualTo(PassProvince.ARABA);
        assertThat(PassProvince.parse("Araba/Álava")).isEqualTo(PassProvince.ARABA);
        assertThat(PassProvince.parse("BIZKAIA")).isEqualTo(PassProvince.BIZKAIA);
        assertThat(PassProvince.parse("Gipuzkoa")).isEqualTo(PassProvince.GIPUZKOA);
        assertThat(PassProvince.parse("Navarra")).isNull();
        assertThat(PassProvince.parse(null)).isNull();
    }

    @Test
    void namesAPassAfterTheNamedPassOpenStreetMapMapsBesideIt() {
        PassNames names = new PassNames();

        // Where the bulletin puts the BI-623's pass, and the AP-68's at Altube.
        assertThat(names.near(-2.64611, 43.10103)).contains("Urkiola");
        assertThat(names.near(-2.87328, 42.95671)).contains("Puerto de Altube");
        // The BI-3148's, near Morga: no named pass within reach.
        assertThat(names.near(-2.75744, 43.28338)).isEmpty();
    }
}
