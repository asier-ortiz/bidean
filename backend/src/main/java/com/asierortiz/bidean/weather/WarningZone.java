package com.asierortiz.bidean.weather;

import com.asierortiz.bidean.towns.Province;
import java.util.Arrays;
import java.util.Optional;

/**
 * The zones Euskalmet warns by, on land, under the names its API gives them: the coast and the
 * interior of Bizkaia and of Gipuzkoa, the centre of Álava and its south along the Ebro.
 */
enum WarningZone {
    BIZKAIA_COAST(Province.BIZKAIA),
    BIZKAIA_INTERIOR(Province.BIZKAIA),
    GIPUZKOA_COAST(Province.GIPUZKOA),
    GIPUZKOA_INTERIOR(Province.GIPUZKOA),
    /** Central Álava, between the Cantabrian slopes and the Ebro: Vitoria-Gasteiz and the Llanada. */
    TRANSITION(Province.ARABA),
    /** The Ebro axis: the south of Álava, with the Rioja Alavesa. */
    CORE(Province.ARABA);

    private final Province province;

    WarningZone(Province province) {
        this.province = province;
    }

    /** The province the zone is part of. */
    Province province() {
        return province;
    }

    static Optional<WarningZone> of(String name) {
        return Arrays.stream(values()).filter(zone -> zone.name().equals(name)).findFirst();
    }
}
