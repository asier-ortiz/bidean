package com.asierortiz.bidean.passes;

import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Optional;
import org.jspecify.annotations.Nullable;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

/**
 * The passes of the bulletin by the names the Traffic Directorate's own page gives them, shipped with
 * the application ({@value #RESOURCE}). The bulletin gives a road, a kilometre and a position, and no
 * name; the page gives the name. Naming a pass after the nearest one OpenStreetMap maps
 * ({@link PassNames}) found 51 of 81, left 30 to go by their road, and called a few by the wrong
 * name (La Tejera for the Puerto de Salinas, Iturburu for a pass of the BI-633 that the bulletin
 * places at Iturburu's position).
 *
 * <p>The same list says where a pass is when the bulletin's position is another pass's, or that
 * nothing says where it is.
 */
@Component
class OfficialPasses {

    static final String RESOURCE = "passes/official-passes.tsv";
    /** The bulletin's kilometres are given to a tenth. */
    private static final double SAME_KILOMETRE = 0.05;
    /** A pass moved further than this in the bulletin is not known to be the one listed. */
    static final double WITHIN_METRES = 1_000;

    /**
     * @param name as the Traffic Directorate's page writes it
     * @param placed false when nothing says where the pass is
     * @param longitude where it is, when that is not where the bulletin places it; else null
     */
    record Pass(
            String name,
            boolean placed,
            @Nullable Double longitude,
            @Nullable Double latitude) {}

    private record Listed(String road, double km, double longitude, double latitude, Pass pass) {}

    private final List<Listed> listed = read();

    /**
     * The pass the bulletin reports on a road, at a kilometre (0 when it gives none) and a position: the
     * only one listed on that road, else the one at that kilometre, else the nearest of them. Empty for a
     * road with no pass listed, and for a pass that is none of those listed on its road.
     */
    Optional<Pass> of(String road, double km, double longitude, double latitude) {
        List<Listed> onRoad =
                listed.stream().filter(pass -> pass.road().equals(road)).toList();
        if (onRoad.size() <= 1) {
            return onRoad.stream().findFirst().map(Listed::pass);
        }
        List<Listed> atKilometre = onRoad.stream()
                .filter(pass -> Math.abs(pass.km() - km) < SAME_KILOMETRE)
                .toList();
        if (atKilometre.size() == 1) {
            return Optional.of(atKilometre.getFirst().pass());
        }
        return (atKilometre.isEmpty() ? onRoad : atKilometre)
                .stream()
                        .min(Comparator.comparingDouble(
                                pass -> metres(longitude, latitude, pass.longitude(), pass.latitude())))
                        .filter(pass -> metres(longitude, latitude, pass.longitude(), pass.latitude()) <= WITHIN_METRES)
                        .map(Listed::pass);
    }

    /** Equirectangular: exact enough over a kilometre. */
    private static double metres(double lon1, double lat1, double lon2, double lat2) {
        double radians = Math.PI / 180;
        double x = (lon2 - lon1) * radians * Math.cos((lat1 + lat2) / 2 * radians);
        double y = (lat2 - lat1) * radians;
        return Math.hypot(x, y) * 6_371_008.8;
    }

    private static List<Listed> read() {
        List<Listed> passes = new ArrayList<>();
        try (BufferedReader lines = new BufferedReader(
                new InputStreamReader(new ClassPathResource(RESOURCE).getInputStream(), StandardCharsets.UTF_8))) {
            String line;
            while ((line = lines.readLine()) != null) {
                if (line.isBlank() || line.startsWith("#") || line.startsWith("road\t")) {
                    continue;
                }
                String[] fields = line.split("\t", -1);
                String place = fields.length > 5 ? fields[5].strip() : "";
                Pass pass;
                if (place.isEmpty()) {
                    pass = new Pass(fields[4], true, null, null);
                } else if (place.equals("-")) {
                    pass = new Pass(fields[4], false, null, null);
                } else {
                    String[] at = place.split(",");
                    pass = new Pass(fields[4], true, Double.parseDouble(at[1]), Double.parseDouble(at[0]));
                }
                passes.add(new Listed(
                        fields[0],
                        Double.parseDouble(fields[1]),
                        Double.parseDouble(fields[3]),
                        Double.parseDouble(fields[2]),
                        pass));
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        return List.copyOf(passes);
    }
}
