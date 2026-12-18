package com.asierortiz.bidean.feeds.datex;

import com.asierortiz.bidean.shared.KilometrePoint;
import com.asierortiz.bidean.shared.RoadCode;
import java.util.Locale;
import java.util.Optional;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The slip roads of a junction, as the feed names them where a road's code goes: the road, the
 * kilometre the junction is at and, at times, which of its slip roads or the junction's name.
 * {@code GI-20-5}, {@code N-634-63}, {@code AP-8-121-E}, {@code GI-20-10-3-1}, {@code N-I-434},
 * {@code GI-20-7-Enlace Loiola,} and {@code RAMAL AP8 121 E} were all in the publication of 18 Dec
 * 2026, on eight of its 120 situations, every one of them roadworks.
 *
 * <p>The kilometre is the one in the name. The distances such a record gives are at times that same
 * kilometre and at times metres along the slip road ({@code 0.0} to {@code 180.0} on the
 * {@code GI-20-10-3-1}), which say nothing of where on the road it is.
 *
 * @param road the road the junction is on
 * @param km the kilometre of the road the junction is at
 */
record JunctionRoad(RoadCode road, KilometrePoint km) {

    /** A road's code, the junction's kilometre and whatever tells its slip roads apart. */
    private static final Pattern ROAD_AND_KILOMETRE =
            Pattern.compile("([A-Z]{1,3}-(?:\\d{1,4}[A-Z]?|[IV]{1,3}))-(\\d{1,3})(?:-.*)?");

    /** "RAMAL", a slip road, then the road without its hyphen, the kilometre and a letter. */
    private static final Pattern SLIP_ROAD = Pattern.compile("RAMAL\\s+([A-Z]{1,3}-?\\d{1,4})\\s+(\\d{1,3})(?:\\s.*)?");

    /** Reads a name that is not a road's code; empty when it is not a junction's either. */
    static Optional<JunctionRoad> parse(String raw) {
        String name = raw.strip().toUpperCase(Locale.ROOT);
        for (Pattern pattern : new Pattern[] {ROAD_AND_KILOMETRE, SLIP_ROAD}) {
            Matcher matcher = pattern.matcher(name);
            if (matcher.matches()) {
                Optional<RoadCode> road = RoadCode.parse(matcher.group(1));
                Optional<KilometrePoint> km = KilometrePoint.ofKm(Integer.parseInt(matcher.group(2)));
                if (road.isPresent() && km.isPresent()) {
                    return Optional.of(new JunctionRoad(road.get(), km.get()));
                }
            }
        }
        return Optional.empty();
    }
}
