package com.asierortiz.bidean.feeds.euskadi;

import com.asierortiz.bidean.shared.KilometrePoint;
import com.asierortiz.bidean.shared.RoadCode;
import java.util.Map;
import org.jspecify.annotations.Nullable;

/**
 * Names as Open Data Euskadi publishes them, brought up to date.
 *
 * <p>Two stretches keep the codes they had before they were upgraded: the A-1 through Álava, Treviño
 * and Navarre is still the N-1 there (the N-1 proper starts in Gipuzkoa, at the Etxegarate pass), and
 * the AP-8 toll motorway from Irun to Galdakao is still the A-8, which today starts beyond it. The
 * DGT's DATEX feed and the map tiles use the current codes, so without this each road would be split
 * across two pages, with the cameras and history on one and the live incidents on the other.
 */
final class EuskadiNames {

    /** The N-1 is the A-1 before this kilometre: Gipuzkoa begins at Etxegarate, around km 404. */
    static final double A1_UNTIL_KM = 404;

    /** The A-8 is the AP-8 before this kilometre: the toll motorway ends past Galdakao, around km 106. */
    static final double AP8_UNTIL_KM = 106;

    private static final RoadCode N_1 = new RoadCode("N-1");
    private static final RoadCode A_1 = new RoadCode("A-1");
    private static final RoadCode A_8 = new RoadCode("A-8");
    private static final RoadCode AP_8 = new RoadCode("AP-8");

    /** Municipalities published under a name they no longer use. */
    private static final Map<String, String> MUNICIPALITIES =
            Map.of("Etxebarri, Ant S. Esteban-Etxebarri D. E.", "Etxebarri");

    private EuskadiNames() {}

    /** The road's current code; a stretch without a kilometre keeps the code it was published with. */
    static @Nullable RoadCode road(@Nullable String raw, @Nullable KilometrePoint km) {
        RoadCode road = RoadCode.parse(raw).orElse(null);
        if (road == null || km == null) {
            return road;
        }
        if (road.equals(N_1) && km.km() < A1_UNTIL_KM) {
            return A_1;
        }
        if (road.equals(A_8) && km.km() < AP8_UNTIL_KM) {
            return AP_8;
        }
        return road;
    }

    static @Nullable String municipality(@Nullable String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String name = raw.strip();
        return MUNICIPALITIES.getOrDefault(name, name);
    }
}
