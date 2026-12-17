package com.asierortiz.bidean.passes;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** What a pass allows a class of vehicle, from least to most restrictive. */
enum PassState {
    OPEN,
    CAUTION,
    CHAINS,
    CLOSED,
    /** Published in words Bidean does not know: the bulletin's own text says it. */
    UNKNOWN;

    /** "T: Cadenas C: Cerrado A: Cerrado": cars (turismos), lorries (camiones), articulated lorries. */
    private static final Pattern CLASSES = Pattern.compile("([TCA]):\\s*(.+?)(?=\\s+[TCA]:|$)");

    static PassState of(String word) {
        String text = word.strip().toLowerCase(Locale.ROOT);
        if (text.startsWith("abierto")) {
            return OPEN;
        }
        if (text.startsWith("precauci")) {
            return CAUTION;
        }
        if (text.contains("cadenas")) {
            return CHAINS;
        }
        if (text.startsWith("cerrado")) {
            return CLOSED;
        }
        return UNKNOWN;
    }

    /** The more restrictive of the two; an unknown state yields to a known one. */
    PassState worse(PassState other) {
        if (this == UNKNOWN || other == UNKNOWN) {
            return this == UNKNOWN ? other : this;
        }
        return compareTo(other) >= 0 ? this : other;
    }

    /** The state of each class of vehicle, as the bulletin's level gives it. */
    record ByVehicle(PassState cars, PassState lorries, PassState articulated) {

        static ByVehicle parse(String level) {
            PassState cars = UNKNOWN;
            PassState lorries = UNKNOWN;
            PassState articulated = UNKNOWN;
            Matcher matcher = CLASSES.matcher(level.strip());
            while (matcher.find()) {
                PassState state = of(matcher.group(2));
                switch (matcher.group(1)) {
                    case "T" -> cars = state;
                    case "C" -> lorries = state;
                    default -> articulated = state;
                }
            }
            return new ByVehicle(cars, lorries, articulated);
        }

        ByVehicle worse(ByVehicle other) {
            return new ByVehicle(
                    cars.worse(other.cars), lorries.worse(other.lorries), articulated.worse(other.articulated));
        }
    }
}
