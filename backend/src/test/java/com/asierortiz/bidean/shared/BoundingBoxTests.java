package com.asierortiz.bidean.shared;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class BoundingBoxTests {

    @Test
    void readsMinLonMinLatMaxLonMaxLat() {
        assertThat(BoundingBox.valueOf("-2.75, 42.80,-2.60,42.90"))
                .isEqualTo(new BoundingBox(-2.75, 42.80, -2.60, 42.90));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "1,2,3", "a,b,c,d", "-2.6,42.8,-2.75,42.9", "0,95,1,96"})
    void rejectsAnythingElse(String raw) {
        assertThatIllegalArgumentException().isThrownBy(() -> BoundingBox.valueOf(raw));
    }
}
