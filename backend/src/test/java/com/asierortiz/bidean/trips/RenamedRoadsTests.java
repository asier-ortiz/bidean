package com.asierortiz.bidean.trips;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.entry;

import com.asierortiz.bidean.history.KilometreLocation;
import com.asierortiz.bidean.shared.RoadCode;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;
import org.junit.jupiter.api.Test;

/** Which codes with no page are roads that have one, by the kilometre posts they share. */
class RenamedRoadsTests {

    static final RoadCode BI2235 = RoadCode.valueOf("BI-2235");
    static final RoadCode BI3215 = RoadCode.valueOf("BI-3215");
    static final RoadCode GI2632 = RoadCode.valueOf("GI-2632");
    static final RoadCode N634 = RoadCode.valueOf("N-634");
    static final RoadCode BI3724 = RoadCode.valueOf("BI-3724");

    /** The meridian the roads here run along, a post to each hundredth of a degree. */
    static final double ROAD = -2.25;

    @Test
    void readsACodeWithNoPageAsTheRoadWhosePostsItShares() {
        List<KilometreLocation> points = new ArrayList<>(posts(BI3215, 0, 22, 43.00));
        // The feeds' code for it: three of the same posts, learnt some metres off where they stand.
        points.add(post(BI2235, 0, 43.0001));
        points.add(post(BI2235, 3, 43.0302));
        points.add(post(BI2235, 4, 43.0399));

        assertThat(RenamedRoads.of(Set.of(BI2235), points)).containsExactly(entry(BI3215, BI2235));
    }

    @Test
    void leavesAloneACodeThatSharesOnePostOrNoneAtAll() {
        List<KilometreLocation> points = new ArrayList<>(posts(BI3215, 0, 22, 43.00));
        // One post in common: two roads that set off from the same junction.
        points.add(post(BI2235, 0, 43.0001));
        points.add(post(BI2235, 3, 43.0800));
        // The same places under other numbers: the old road beside it, counted from elsewhere.
        points.addAll(posts(GI2632, 2, 24, 43.00));
        // The same numbers some way off: 150 m is another road.
        points.add(new KilometreLocation(N634, 5, ROAD + 0.00185, 43.05));
        points.add(new KilometreLocation(N634, 6, ROAD + 0.00185, 43.06));

        assertThat(RenamedRoads.of(Set.of(BI2235, GI2632, N634), points)).isEmpty();
    }

    @Test
    void neverReadsARoadWithAPageAsAnother() {
        List<KilometreLocation> points = new ArrayList<>(posts(BI3215, 0, 22, 43.00));
        points.addAll(posts(BI2235, 0, 4, 43.00));

        // Both have a page: each is told under its own code, whatever posts they share.
        assertThat(RenamedRoads.of(Set.of(BI2235, BI3215), points)).isEmpty();
        // And with no page for either there is nothing to read either as.
        assertThat(RenamedRoads.of(Set.of(), points)).isEmpty();
    }

    @Test
    void readsAStretchGivenANumberOfItsOwnAsTheRoadItIsAStretchOf() {
        // The N-634 through Muskiz, which its province renumbered: posts 121 to 128 of the road's 136.
        List<KilometreLocation> points = new ArrayList<>(posts(N634, 0, 136, 42.00));
        points.addAll(posts(BI3724, 121, 128, 43.21));
        // And a road that crosses it at two of them, sharing fewer.
        points.add(post(GI2632, 121, 43.21));
        points.add(post(GI2632, 122, 43.22));

        assertThat(RenamedRoads.of(Set.of(N634, GI2632), points)).containsExactly(entry(BI3724, N634));
    }

    /** A road's posts northwards along the meridian, the first at a latitude. */
    private static List<KilometreLocation> posts(RoadCode road, int from, int to, double latitude) {
        List<KilometreLocation> posts = new ArrayList<>();
        for (int km = from; km <= to; km++) {
            posts.add(post(road, km, latitude + (km - from) / 100.0));
        }
        return posts;
    }

    private static KilometreLocation post(RoadCode road, int km, double latitude) {
        return new KilometreLocation(road, km, ROAD, latitude);
    }
}
