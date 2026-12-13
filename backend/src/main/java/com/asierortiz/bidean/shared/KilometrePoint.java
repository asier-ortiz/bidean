package com.asierortiz.bidean.shared;

import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.jspecify.annotations.Nullable;

/**
 * A position along a road, in kilometres from its origin (the "punto kilométrico").
 *
 * <p>Feeds write it as kilometres ({@code "30.0"}), as metres ({@code 30000.0} in DATEX) or as
 * {@code "016+500"} (km 16.5, cameras). Values outside any Basque road are rejected: the city
 * publishers fill the field with numbers such as {@code 3.24E7}.
 */
public record KilometrePoint(double km) implements Comparable<KilometrePoint> {

    /** No road in the Basque Country goes past this kilometre (the N-1 ends around km 470). */
    static final double MAX_KM = 1_000;

    private static final Pattern PLUS_NOTATION = Pattern.compile("(\\d{1,4})\\+(\\d{1,3})");

    public KilometrePoint {
        if (!Double.isFinite(km) || km < 0 || km > MAX_KM) {
            throw new IllegalArgumentException("Not a kilometre point: " + km);
        }
    }

    public static Optional<KilometrePoint> ofKm(double km) {
        return Double.isFinite(km) && km >= 0 && km <= MAX_KM ? Optional.of(new KilometrePoint(km)) : Optional.empty();
    }

    public static Optional<KilometrePoint> ofMetres(double metres) {
        return ofKm(metres / 1_000);
    }

    /** Parses {@code "30.0"} or {@code "016+500"}; empty for anything else. */
    public static Optional<KilometrePoint> parse(@Nullable String raw) {
        if (raw == null || raw.isBlank()) {
            return Optional.empty();
        }
        String value = raw.strip();
        Matcher plus = PLUS_NOTATION.matcher(value);
        if (plus.matches()) {
            return ofKm(Integer.parseInt(plus.group(1)) + Integer.parseInt(plus.group(2)) / 1_000.0);
        }
        try {
            return ofKm(Double.parseDouble(value));
        } catch (NumberFormatException e) {
            return Optional.empty();
        }
    }

    @Override
    public int compareTo(KilometrePoint other) {
        return Double.compare(km, other.km);
    }
}
