package com.asierortiz.bidean.shared;

import java.util.List;
import org.jspecify.annotations.Nullable;

/**
 * Roads that go by two names, both still published. One road is one page: either name is read as the
 * same road ({@link RoadCode#parse(String)}), and the road says what else it is called.
 *
 * <ul>
 *   <li>The Txorierri corridor was the N-637 and is the BI-30. The live feed says BI-30 and, now and
 *       then, N-637, and the Provincial Council of Bizkaia files its cameras under N-637; they stand
 *       by the BI-30's posts of the same kilometres.
 *   <li>The A-8 between Larraskitu (km 115) and Trapaga (km 126.5) is officially the BI-10 since the
 *       Provincial Council of Bizkaia renamed it. It is one carriageway with the A-8's kilometres;
 *       its cameras and its history are published as the A-8, which is what drivers and their
 *       navigation still call it, and the live feed publishes that stretch under both names. It
 *       stays the A-8 here, which says where its official name is another.
 * </ul>
 */
public final class RoadNames {

    /** How a road's other name relates to it. */
    public enum Kind {
        /** The name the whole road had before. */
        FORMER,
        /** The official name of a stretch of it. */
        STRETCH
    }

    /**
     * @param kmFrom where the stretch that goes by the name begins; null when it is the whole road
     * @param kmTo where it ends
     */
    public record OtherName(
            String name,
            Kind kind,
            @Nullable Double kmFrom,
            @Nullable Double kmTo) {}

    private record Entry(String road, OtherName other) {}

    private static final List<Entry> ENTRIES = List.of(
            new Entry("BI-30", new OtherName("N-637", Kind.FORMER, null, null)),
            new Entry("A-8", new OtherName("BI-10", Kind.STRETCH, 115.0, 126.5)));

    private RoadNames() {}

    /** The code a road is known by here, given any of its names in canonical spelling. */
    static String read(String code) {
        return ENTRIES.stream()
                .filter(entry -> entry.other().name().equals(code))
                .map(Entry::road)
                .findFirst()
                .orElse(code);
    }

    /** What else the road is called; empty for nearly every road. */
    public static List<OtherName> of(String road) {
        return ENTRIES.stream()
                .filter(entry -> entry.road().equals(road))
                .map(Entry::other)
                .toList();
    }
}
