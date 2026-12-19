package com.asierortiz.bidean.passes;

import com.asierortiz.bidean.passes.PassState.ByVehicle;
import com.asierortiz.bidean.towns.Province;
import java.time.Instant;
import java.util.Objects;
import java.util.stream.Stream;
import org.jspecify.annotations.Nullable;

/**
 * A mountain pass and what it allows each class of vehicle, as the latest bulletin says.
 *
 * @param id the road and the pass's name, or its position when it has none
 * @param name as the Traffic Directorate's page calls it; for a pass it does not list, the name of
 *     the nearest pass OpenStreetMap maps, or null when none lies near
 * @param province null when the bulletin gives none of the three
 * @param direction the destination the bulletin gives; null when it gives none, or when it lists the
 *     pass once per direction and the two were merged
 * @param cause as published ("Nevando", "Nieve / Hielo"), when the bulletin gives one
 * @param level the bulletin's own words, such as {@code T: Cadenas C: Cerrado A: Cerrado}
 * @param longitude where the pass is, in WGS 84; null, with the latitude, for the one the bulletin
 *     gives another pass's position and no kilometre, and nothing else places (Barezi)
 */
record MountainPass(
        String id,
        @Nullable String name,
        @Nullable String road,
        @Nullable Province province,
        @Nullable String direction,
        @Nullable String cause,
        PassState cars,
        PassState lorries,
        PassState articulated,
        String level,
        Instant reportedAt,
        @Nullable Double longitude,
        @Nullable Double latitude) {

    ByVehicle states() {
        return new ByVehicle(cars, lorries, articulated);
    }

    /** The most restrictive state of any class of vehicle. */
    PassState worst() {
        return Stream.of(cars, lorries, articulated).reduce(PassState.UNKNOWN, PassState::worse);
    }

    /** The same pass reported for the other direction: the more restrictive state of each class. */
    MountainPass merge(MountainPass other) {
        ByVehicle states = states().worse(other.states());
        boolean mine = worst().worse(other.worst()) == worst();
        return new MountainPass(
                id,
                name,
                road,
                province != null ? province : other.province,
                Objects.equals(direction, other.direction) ? direction : null,
                cause != null ? cause : other.cause,
                states.cars(),
                states.lorries(),
                states.articulated(),
                mine ? level : other.level,
                reportedAt.isAfter(other.reportedAt) ? reportedAt : other.reportedAt,
                longitude,
                latitude);
    }
}
