package com.asierortiz.bidean.passes;

import com.asierortiz.bidean.passes.PassState.ByVehicle;
import java.time.Instant;
import java.util.Objects;
import java.util.stream.Stream;
import org.jspecify.annotations.Nullable;

/**
 * A mountain pass and what it allows each class of vehicle, as the latest bulletin says.
 *
 * @param id the road and the pass's name, or its position when it has none
 * @param name from OpenStreetMap; null when no named pass lies near
 * @param direction the destination the bulletin gives; null when it gives none, or when it lists the
 *     pass once per direction and the two were merged
 * @param cause as published ("Nevando", "Nieve / Hielo"), when the bulletin gives one
 * @param level the bulletin's own words, such as {@code T: Cadenas C: Cerrado A: Cerrado}
 */
record MountainPass(
        String id,
        @Nullable String name,
        @Nullable String road,
        @Nullable String direction,
        @Nullable String cause,
        PassState cars,
        PassState lorries,
        PassState articulated,
        String level,
        Instant reportedAt,
        double longitude,
        double latitude) {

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
