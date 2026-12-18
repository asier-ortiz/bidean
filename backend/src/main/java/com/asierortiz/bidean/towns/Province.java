package com.asierortiz.bidean.towns;

import java.text.Normalizer;
import java.util.Arrays;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import org.jspecify.annotations.Nullable;

/** The three provinces of the Basque Country. */
public enum Province {
    ARABA("araba-alava", "araba", "alava"),
    BIZKAIA("bizkaia", "vizcaya"),
    GIPUZKOA("gipuzkoa", "guipuzcoa");

    private final String slug;
    private final List<String> shorter;

    Province(String slug, String... shorter) {
        this.slug = slug;
        this.shorter = List.of(shorter);
    }

    /**
     * Its name in page URLs: its official name as a URL writes it, as a town's is. Araba/Álava is
     * {@code araba-alava}.
     */
    public String slug() {
        return slug;
    }

    /** The province a slug means: its own, or one of the names it also goes by ({@code alava}, {@code vizcaya}). */
    public static Optional<Province> find(String slug) {
        return Arrays.stream(values())
                .filter(province -> province.slug.equals(slug) || province.shorter.contains(slug))
                .findFirst();
    }

    /**
     * As a feed writes it: {@code Alava-Araba}, {@code Araba/Álava}, {@code BIZKAIA}, {@code Gipuzkoa}.
     * Empty for anything else, such as the {@code Desconocida} of a record with no place.
     */
    public static Optional<Province> parse(@Nullable String raw) {
        if (raw == null) {
            return Optional.empty();
        }
        String name = Normalizer.normalize(raw, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT);
        if (name.contains("araba") || name.contains("alava")) {
            return Optional.of(ARABA);
        }
        if (name.contains("bizkaia") || name.contains("vizcaya")) {
            return Optional.of(BIZKAIA);
        }
        if (name.contains("gipuzkoa") || name.contains("guipuzcoa")) {
            return Optional.of(GIPUZKOA);
        }
        return Optional.empty();
    }

    /** From the first two digits of a municipality's code: 01, 48 and 20. */
    static Province ofIneCode(String code) {
        return switch (code.substring(0, 2)) {
            case "01" -> ARABA;
            case "48" -> BIZKAIA;
            case "20" -> GIPUZKOA;
            default -> throw new IllegalArgumentException("Not a Basque municipality: " + code);
        };
    }
}
