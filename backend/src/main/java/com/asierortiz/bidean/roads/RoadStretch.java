package com.asierortiz.bidean.roads;

import com.asierortiz.bidean.shared.RoadCode;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.jspecify.annotations.Nullable;

/**
 * What a map of several roads is asked to draw of one of them: the whole road, written as its code
 * ({@code AP-8}), or the stretch between two of its kilometre points ({@code AP-8:88.5-103.6}, in
 * either order), which is what a visitor follows of a road they drive part of.
 *
 * <p>{@link #valueOf(String)} lets Spring bind it straight from a request parameter; what is neither
 * becomes a 400 Problem Details response.
 *
 * @param road the road
 * @param from the lower kilometre point of the stretch; null for the whole road
 * @param to the higher one; null with {@code from}
 */
record RoadStretch(
        RoadCode road, @Nullable Double from, @Nullable Double to) {

    /** The kilometres a road's numbering may reach: the web client stores no stretch beyond them. */
    static final double MAX_KM = 1000;

    private static final Pattern STRETCH =
            Pattern.compile("(.+):(\\d{1,4}(?:\\.\\d{1,3})?)-(\\d{1,4}(?:\\.\\d{1,3})?)");

    RoadStretch {
        if ((from == null) != (to == null)) {
            throw new IllegalArgumentException("A stretch has two kilometre points");
        }
        if (from != null && to != null) {
            if (from > MAX_KM || to > MAX_KM) {
                throw new IllegalArgumentException("No road has a kilometre " + Math.max(from, to));
            }
            if (from > to) {
                Double higher = from;
                from = to;
                to = higher;
            }
        }
    }

    /** The whole of a road. */
    static RoadStretch whole(RoadCode road) {
        return new RoadStretch(road, null, null);
    }

    public static RoadStretch valueOf(String raw) {
        Matcher stretch = STRETCH.matcher(raw.strip());
        if (!stretch.matches()) {
            return whole(RoadCode.valueOf(raw));
        }
        try {
            return new RoadStretch(
                    RoadCode.valueOf(stretch.group(1)),
                    Double.valueOf(stretch.group(2)),
                    Double.valueOf(stretch.group(3)));
        } catch (NumberFormatException e) {
            // What matched is digits with a point at most: said for whoever reads this, not for it to happen.
            throw new IllegalArgumentException("A stretch is two kilometre points: AP-8:88.5-103.6", e);
        }
    }

    boolean isWhole() {
        return from == null;
    }
}
