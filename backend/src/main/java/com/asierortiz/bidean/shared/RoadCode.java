package com.asierortiz.bidean.shared;

import java.util.Comparator;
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
 * {@code "N - 637"}, {@code "N-I"}, and OpenStreetMap {@code "N-121-A"} for the N-121A);
 * {@link #parse(String)} reduces them all to one code, so that incidents, cameras, history and
 * course of a road meet on the same key. A road renamed is read by its new name under the old one too.
 */
public record RoadCode(String value) implements Comparable<RoadCode> {

    private static final Pattern CANONICAL = Pattern.compile("[A-Z]{1,3}-\\d{1,4}[A-Z]?");
    private static final Pattern PREFIX_AND_NUMBER = Pattern.compile("([A-Z]{1,3})-?(\\d{1,4})-?([A-Z]?)");
    /** The old national roads keep their Roman numerals in some feeds: N-I is the N-1. */
    private static final Pattern ROMAN_NATIONAL = Pattern.compile("N-?(I|II|III|IV|V|VI)");

    private static final Map<String, String> ROMAN =
            Map.of("I", "1", "II", "2", "III", "3", "IV", "4", "V", "5", "VI", "6");

    /**
     * Roads renamed, by their old name, which is still published. The Txorierri corridor was the N-637
     * and is the BI-30: the live feed says BI-30 and, now and then, N-637, and the Provincial Council
     * of Bizkaia files its cameras under N-637, which stand by the BI-30's posts of the same kilometres.
     */
    private static final Map<String, String> RENAMED = Map.of("N-637", "BI-30");

    private static final Comparator<RoadCode> NATURAL_ORDER = Comparator.comparing(RoadCode::prefix)
            .thenComparingInt(RoadCode::number)
            .thenComparing(RoadCode::value);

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
            String code = matcher.group(1) + "-" + matcher.group(2) + matcher.group(3);
            return Optional.of(new RoadCode(RENAMED.getOrDefault(code, code)));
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

    /** Network prefix, e.g. {@code AP} in {@code AP-68}. */
    public String prefix() {
        return value.substring(0, value.indexOf('-'));
    }

    /** Road number, for ordering: {@code 68} in {@code AP-68}. */
    public int number() {
        return Integer.parseInt(value.substring(value.indexOf('-') + 1).replaceAll("\\D", ""));
    }

    /** Natural order: by prefix, then by number, so that A-8 comes before A-15. */
    @Override
    public int compareTo(RoadCode other) {
        return NATURAL_ORDER.compare(this, other);
    }

    @Override
    public String toString() {
        return value;
    }
}
