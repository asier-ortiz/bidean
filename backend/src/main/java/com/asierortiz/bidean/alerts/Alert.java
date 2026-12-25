package com.asierortiz.bidean.alerts;

import com.asierortiz.bidean.shared.TravelDirection;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.time.LocalTime;
import java.util.List;
import org.jspecify.annotations.Nullable;

/**
 * What a browser wants to hear about, under one name: its stretches of road (the roads its visitor
 * follows, eight to an alert), on which days and between which hours
 * (Basque local time; a window that ends before it starts runs past midnight), and whether to say so
 * when the incident clears. A browser that watches its way out and its way back sends the same roads
 * twice, each time with the hours of one of them, and with the roads it follows one way turned round
 * for the way back.
 *
 * @param days ISO weekdays, 1 Monday … 7 Sunday
 */
record Alert(
        @NotBlank @Size(max = 60) String name,
        @NotEmpty @Size(max = 8) List<@Valid Leg> legs,
        @NotEmpty @Size(max = 7) List<@NotNull @Min(1) @Max(7) Integer> days,
        @NotNull LocalTime from,
        @NotNull LocalTime to,
        boolean cleared) {

    /**
     * A stretch of road; without kilometres, the whole road.
     *
     * @param direction the way the visitor goes along it, by kilometre points: incidents that only
     *     concern the other way are left out; without one, or with {@code BOTH}, every incident counts
     */
    record Leg(
            @NotBlank @Size(max = 12) String road,
            @Nullable @Min(0) @Max(1000) Double from,
            @Nullable @Min(0) @Max(1000) Double to,
            @Nullable TravelDirection direction) {}
}
