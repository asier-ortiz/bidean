package com.asierortiz.bidean.feeds.names;

import java.util.Map;
import org.jspecify.annotations.Nullable;

/**
 * Municipality names as the feeds publish them, brought to the name each goes by. Both feeds write
 * Etxebarri (Bizkaia) under its long official name at times, which would make it a town apart from
 * the one its history is filed under.
 */
public final class Municipalities {

    /** Published names and the name the municipality goes by. */
    private static final Map<String, String> CURRENT = Map.of("Etxebarri, Ant S. Esteban-Etxebarri D. E.", "Etxebarri");

    private Municipalities() {}

    /** The municipality's name, without surrounding spaces; null for none. */
    public static @Nullable String name(@Nullable String raw) {
        if (raw == null || raw.isBlank()) {
            return null;
        }
        String name = raw.strip();
        return CURRENT.getOrDefault(name, name);
    }
}
