package com.asierortiz.bidean.alerts;

import static org.assertj.core.api.Assertions.assertThat;

import com.asierortiz.bidean.shared.RoadCode;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;
import org.junit.jupiter.api.Test;

class AlertMatcherTests {

    static final RoadCode AP68 = RoadCode.valueOf("AP-68");

    static Alert commute(int fromHour, int toHour, Integer... days) {
        return new Alert(
                "Casa → trabajo",
                List.of(new Alert.Leg("ap68", 0.0, 20.0), new Alert.Leg("A-8", null, null)),
                List.of(days),
                LocalTime.of(fromHour, 0),
                LocalTime.of(toHour, 0),
                true);
    }

    @Test
    void matchesIncidentsOnTheStretchesWithinTheWindow() {
        Alert alert = commute(7, 10, 1, 2, 3, 4, 5);
        LocalDateTime mondayMorning = LocalDateTime.of(2026, 12, 14, 8, 30);

        assertThat(AlertMatcher.match(List.of(alert), AP68, 12.0, null, mondayMorning))
                .contains(alert);
        assertThat(AlertMatcher.match(List.of(alert), AP68, 30.0, null, mondayMorning))
                .isEmpty();
        assertThat(AlertMatcher.match(List.of(alert), RoadCode.valueOf("A-8"), 125.0, null, mondayMorning))
                .contains(alert);
        // Without a kilometre it could be anywhere on the road.
        assertThat(AlertMatcher.match(List.of(alert), AP68, null, null, mondayMorning))
                .contains(alert);
    }

    @Test
    void staysQuietOutsideTheDaysAndHours() {
        Alert alert = commute(7, 10, 1, 2, 3, 4, 5);

        assertThat(AlertMatcher.match(List.of(alert), AP68, 12.0, null, LocalDateTime.of(2026, 12, 14, 10, 0)))
                .isEmpty();
        assertThat(AlertMatcher.match(List.of(alert), AP68, 12.0, null, LocalDateTime.of(2026, 12, 13, 8, 0)))
                .isEmpty();
    }

    @Test
    void runsAWindowThatEndsBeforeItStartsPastMidnight() {
        Alert nightShift = commute(22, 6, 5);

        assertThat(AlertMatcher.inWindow(nightShift, LocalDateTime.of(2026, 12, 18, 23, 0)))
                .isTrue();
        // Saturday 03:00 is still Friday's night.
        assertThat(AlertMatcher.inWindow(nightShift, LocalDateTime.of(2026, 12, 19, 3, 0)))
                .isTrue();
        assertThat(AlertMatcher.inWindow(nightShift, LocalDateTime.of(2026, 12, 19, 7, 0)))
                .isFalse();
        assertThat(AlertMatcher.inWindow(nightShift, LocalDateTime.of(2026, 12, 18, 3, 0)))
                .isFalse();
    }
}
