package com.asierortiz.bidean.shared;

import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.jspecify.annotations.Nullable;

/**
 * A road identifier in its canonical form: upper-case prefix, a hyphen and a number, as in
 * {@code A-1}, {@code AP-68}, {@code BI-30} or {@code GI-2632}.
 *
 * <p>The feeds spell the same road in several ways ({@code "AP-1 "}, {@code "A8"},
 * {@code "N - 637"}, {@code "N-I"}); {@link #parse(String)} reduces them all to one code, so that
 * incidents, cameras and history of a road meet on the same key.
 */
public record RoadCode(String value) implements Comparable<RoadCode> {

    private static final Pattern CANONICAL = Pattern.compile("[A-Z]{1,3}-\\d{1,4}[A-Z]?");
    private static final Pattern PREFIX_AND_NUMBER = Pattern.compile("([A-Z]{1,3})-?(\\d{1,4}[A-Z]?)");
    /** The old national roads keep their Roman numerals in some feeds: N-I is the N-1. */
    private static final Pattern ROMAN_NATIONAL = Pattern.compile("N-?(I|II|III|IV|V|VI)");

    private static final Map<String, String> ROMAN =
            Map.of("I", "1", "II", "2", "III", "3", "IV", "4", "V", "5", "VI", "6");

    public RoadCode {
        if (!CANONICAL.matcher(value).matches()) {
            throw new IllegalArgumentException("Not a canonical road code: '" + value + "'");
        }
    }

    /** Normalises a road code as published by any feed; empty when it is not a road code at all. */
    public static Optional<RoadCode> parse(@Nullable String raw) {
        if (raw == null) {
            return Optional.empty();
        }
        String compact = raw.strip().toUpperCase(Locale.ROOT).replaceAll("\\s+", "");

        Matcher roman = ROMAN_NATIONAL.matcher(compact);
        if (roman.matches()) {
            return Optional.of(new RoadCode("N-" + ROMAN.get(roman.group(1))));
        }
        Matcher matcher = PREFIX_AND_NUMBER.matcher(compact);
        if (matcher.matches()) {
            return Optional.of(new RoadCode(matcher.group(1) + "-" + matcher.group(2)));
        }
        return Optional.empty();
    }

    /**
     * Like {@link #parse(String)}, but for input that must be a road ({@code ?road=ap-68}): Spring
     * binds request parameters through this method, and the exception becomes a 400 response.
     */
    public static RoadCode valueOf(String raw) {
        return parse(raw).orElseThrow(() -> new IllegalArgumentException("Not a road code: '" + raw + "'"));
    }

    /** Lower-case form used in URLs, e.g. {@code /carretera/ap-68}. */
    public String slug() {
        return value.toLowerCase(Locale.ROOT);
    }

    @Override
    public int compareTo(RoadCode other) {
        return value.compareTo(other.value);
    }

    @Override
    public String toString() {
        return value;
    }
}
