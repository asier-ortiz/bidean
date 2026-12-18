package com.asierortiz.bidean.passes;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

/**
 * Names a pass after the nearest named mountain pass or saddle OpenStreetMap maps, shipped with the
 * application ({@value #RESOURCE}): for a pass the Traffic Directorate's list does not hold
 * ({@link OfficialPasses}), which names every pass of the bulletin as it was on 18 Dec 2026. Within
 * {@value #WITHIN_METRES} m a pass finds its own (Urkiola, Azazeta, Opakua, Barazar…); further out a
 * name is as likely another pass's, and the pass goes by its road.
 */
@Component
class PassNames {

    static final String RESOURCE = "passes/osm-passes.tsv";
    static final double WITHIN_METRES = 800;

    private record Named(String name, double longitude, double latitude) {}

    private final List<Named> names = read();

    Optional<String> near(double longitude, double latitude) {
        Named nearest = null;
        double best = WITHIN_METRES;
        for (Named named : names) {
            double metres = metres(longitude, latitude, named.longitude(), named.latitude());
            if (metres <= best) {
                best = metres;
                nearest = named;
            }
        }
        return Optional.ofNullable(nearest).map(Named::name);
    }

    /** Equirectangular: exact enough over a kilometre. */
    private static double metres(double lon1, double lat1, double lon2, double lat2) {
        double radians = Math.PI / 180;
        double x = (lon2 - lon1) * radians * Math.cos((lat1 + lat2) / 2 * radians);
        double y = (lat2 - lat1) * radians;
        return Math.hypot(x, y) * 6_371_008.8;
    }

    private static List<Named> read() {
        List<Named> names = new ArrayList<>();
        try (BufferedReader lines = new BufferedReader(
                new InputStreamReader(new ClassPathResource(RESOURCE).getInputStream(), StandardCharsets.UTF_8))) {
            String line;
            while ((line = lines.readLine()) != null) {
                if (line.isBlank() || line.startsWith("#") || line.startsWith("name\t")) {
                    continue;
                }
                String[] fields = line.split("\t");
                names.add(new Named(fields[0], Double.parseDouble(fields[1]), Double.parseDouble(fields[2])));
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        return List.copyOf(names);
    }
}
