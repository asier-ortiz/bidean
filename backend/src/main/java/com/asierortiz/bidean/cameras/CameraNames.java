package com.asierortiz.bidean.cameras;

import java.util.Optional;
import java.util.regex.Pattern;

/**
 * The name a driver would know a camera by. The Provincial Council of Bizkaia publishes its cameras
 * under its own labels: "CCTV 105 - Bilbao Oeste (Miraflores)", "CCTV 205 - Cámara DOMO en Nudo Asua",
 * and on the AP-8 nothing but the device's code, "SLO_DOM_001D (18) PK 75+500". The label goes, the
 * place stays; a name that is only a code is no name.
 */
final class CameraNames {

    /** "SLO_DOM_001D (18) PK 75+500": site, kind of device and number. */
    private static final Pattern DEVICE_CODE = Pattern.compile("^[A-Z0-9]{2,4}_[A-Z]{3}_\\d+.*$");

    /** "CCTV 105 - ", "DOMO 96 - ", "DOMO - ", "CCTV 606". */
    private static final Pattern LABEL =
            Pattern.compile("^(?:CCTV|DOMO)\\s*(?:\\d+\\s*(?:-\\s*)?|-\\s*)", Pattern.CASE_INSENSITIVE);

    /** "Cámara DOMO en ", "DOMO ": the kind of camera, which says nothing of where it is. */
    private static final Pattern DOME =
            Pattern.compile("^(?:c[áa]mara\\s+)?domo\\s+(?:en\\s+)?", Pattern.CASE_INSENSITIVE | Pattern.UNICODE_CASE);

    private CameraNames() {}

    /** The published name without the publisher's labels; empty when nothing but a code is left. */
    static Optional<String> readable(String published) {
        String name = published.strip();
        if (DEVICE_CODE.matcher(name).matches()) {
            return Optional.empty();
        }
        name = LABEL.matcher(name).replaceFirst("");
        name = DOME.matcher(name).replaceFirst("").strip();
        if (name.isEmpty()) {
            return Optional.empty();
        }
        return Optional.of(Character.toUpperCase(name.charAt(0)) + name.substring(1));
    }
}
