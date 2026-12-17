package com.asierortiz.bidean.feeds.names;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class MunicipalitiesTests {

    @Test
    void bringsALongOfficialNameToTheOneTheMunicipalityGoesBy() {
        assertThat(Municipalities.name(" Etxebarri, Ant S. Esteban-Etxebarri D. E. "))
                .isEqualTo("Etxebarri");
    }

    @Test
    void keepsEveryOtherNameAsPublished() {
        // Etxebarria, near Markina, is another municipality.
        assertThat(Municipalities.name("Etxebarria")).isEqualTo("Etxebarria");
        assertThat(Municipalities.name("ARRASATE/MONDRAGÓN")).isEqualTo("ARRASATE/MONDRAGÓN");
        assertThat(Municipalities.name("  ")).isNull();
        assertThat(Municipalities.name(null)).isNull();
    }
}
