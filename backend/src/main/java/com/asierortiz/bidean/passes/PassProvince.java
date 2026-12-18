package com.asierortiz.bidean.passes;

import java.text.Normalizer;
import java.util.Locale;
import org.jspecify.annotations.Nullable;

/** The province a pass is in, of the three of the Basque Country. */
enum PassProvince {
    ARABA,
    BIZKAIA,
    GIPUZKOA;

    /** Reads it as the bulletin writes it ({@code Alava-Araba}, {@code Bizkaia}, {@code Gipuzkoa}); null for any other. */
    static @Nullable PassProvince parse(@Nullable String raw) {
        if (raw == null) {
            return null;
        }
        String name = Normalizer.normalize(raw, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT);
        if (name.contains("araba") || name.contains("alava")) {
            return ARABA;
        }
        if (name.contains("bizkaia") || name.contains("vizcaya")) {
            return BIZKAIA;
        }
        if (name.contains("gipuzkoa") || name.contains("guipuzcoa")) {
            return GIPUZKOA;
        }
        return null;
    }
}
