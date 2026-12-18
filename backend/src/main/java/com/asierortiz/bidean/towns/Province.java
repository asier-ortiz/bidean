package com.asierortiz.bidean.towns;

/** The three provinces of the Basque Country, as the feeds write them. */
public enum Province {
    ARABA,
    BIZKAIA,
    GIPUZKOA;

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
