package com.asierortiz.bidean.shared;

import static com.asierortiz.bidean.shared.TravelDirection.BOTH;
import static com.asierortiz.bidean.shared.TravelDirection.DECREASING;
import static com.asierortiz.bidean.shared.TravelDirection.INCREASING;
import static com.asierortiz.bidean.shared.TravelDirection.UNKNOWN;
import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class TravelDirectionTests {

    @Test
    void onlyTheTwoSingleDirectionsAreOpposites() {
        assertThat(INCREASING.isOpposite(DECREASING)).isTrue();
        assertThat(DECREASING.isOpposite(INCREASING)).isTrue();
        assertThat(INCREASING.isOpposite(INCREASING)).isFalse();
        for (TravelDirection any : TravelDirection.values()) {
            assertThat(any.isOpposite(BOTH)).isFalse();
            assertThat(any.isOpposite(UNKNOWN)).isFalse();
            assertThat(BOTH.isOpposite(any)).isFalse();
        }
    }
}
