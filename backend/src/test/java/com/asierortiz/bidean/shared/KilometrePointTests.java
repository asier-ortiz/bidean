package com.asierortiz.bidean.shared;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class KilometrePointTests {

    @ParameterizedTest(name = "\"{0}\" is km {1}")
    @CsvSource({"30.0, 30", "417, 417", "016+500, 16.5", "008+500, 8.5", "0.0, 0"})
    void parsesKilometresAndThePlusNotation(String raw, double expected) {
        assertThat(KilometrePoint.parse(raw)).contains(new KilometrePoint(expected));
    }

    @Test
    void convertsTheMetresUsedByDatex() {
        assertThat(KilometrePoint.ofMetres(30_000.0)).contains(new KilometrePoint(30));
    }

    /** The city publishers fill the kilometre fields with values like these. */
    @ParameterizedTest
    @ValueSource(strings = {"3.24E7", "-3600000.0", "8.274E7", "NaN", "abc", ""})
    void rejectsValuesNoRoadCanHave(String raw) {
        assertThat(KilometrePoint.parse(raw)).isEmpty();
    }
}
