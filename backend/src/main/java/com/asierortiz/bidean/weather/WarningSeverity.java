package com.asierortiz.bidean.weather;

import java.util.Arrays;
import java.util.Locale;
import java.util.Optional;
import org.jspecify.annotations.Nullable;

/** How serious a warning is, in Euskalmet's colours: a yellow "aviso", an orange "alerta", a red "alarma". */
enum WarningSeverity {
    YELLOW,
    ORANGE,
    RED;

    /**
     * The level a warning's own words give it: "Aviso Amarillo por nieve…", "Alerta Naranja…", "Alarma
     * Roja…". The service gives one level for a zone's day, that of its most serious warning, so a
     * yellow warning for snow beside an orange one for the sea would otherwise pass for orange.
     */
    static Optional<WarningSeverity> inWords(@Nullable String spanish) {
        if (spanish == null) {
            return Optional.empty();
        }
        String words = spanish.toLowerCase(Locale.ROOT);
        if (words.contains("alarma roja")) {
            return Optional.of(RED);
        }
        if (words.contains("alerta naranja")) {
            return Optional.of(ORANGE);
        }
        if (words.contains("aviso amarillo")) {
            return Optional.of(YELLOW);
        }
        return Optional.empty();
    }

    /** Empty for {@code GREEN}, which warns of nothing, and for a word the service has not been seen to use. */
    static Optional<WarningSeverity> of(String name) {
        return Arrays.stream(values())
                .filter(severity -> severity.name().equals(name))
                .findFirst();
    }
}
