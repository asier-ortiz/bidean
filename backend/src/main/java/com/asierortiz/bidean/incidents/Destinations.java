package com.asierortiz.bidean.incidents;

import static java.util.Map.entry;

import com.asierortiz.bidean.history.TownLocation;
import com.asierortiz.bidean.shared.TravelDirection;
import java.text.Normalizer;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Coordinate;

/**
 * Reads the destination the live feed gives as an incident's direction of travel. Operators type it
 * freely: {@code BILBAO}, {@code Bilbao} and {@code BILBO}; {@code IRÚN} and {@code Irun};
 * {@code DONOSTIA/SAN SEBASTIÁN}; {@code EIBAR (POR MALTZAGA)}; {@code AMBOS} for both ways;
 * {@code ASCENDENTE-DONOSTIA} for increasing kilometres. Pure logic over the places it is given.
 */
final class Destinations {

    /** What a destination says: a way outright, or a place to head towards. */
    sealed interface Destination {}

    record Way(TravelDirection direction) implements Destination {}

    record Place(String name, Coordinate at) implements Destination {}

    private static final Set<String> BOTH_WAYS = Set.of("AMBOS", "AMBOS SENTIDOS", "LOS DOS SENTIDOS", "BI NORANZKOAK");
    private static final Set<String> INCREASING = Set.of("ASCENDENTE", "CRECIENTE", "CRECIENTES");
    private static final Set<String> DECREASING = Set.of("DESCENDENTE", "DECRECIENTE", "DECRECIENTES");

    /**
     * Destinations that are not municipalities of the history. Junctions and districts are placed
     * where the cameras named after them stand, Behobia at kilometre 0 of the AP-8; places beyond the
     * Basque Country at their centre. Names nobody can place for sure (Martutene and Garbera, both in
     * Donostia, or a border such as MUGA NAVARRA) are left out on purpose: an unknown direction
     * concerns both ways, a wrong one would hide the incident from half the people it affects.
     */
    static final Map<String, Coordinate> PLACES = Map.ofEntries(
            entry("KUKULARRA", at(-2.9608, 43.3048)),
            entry("ASUA", at(-2.9532, 43.2990)),
            entry("ENEKURI", at(-2.9594, 43.2924)),
            entry("RONTEGI", at(-2.9760, 43.2951)),
            entry("ALTUBE", at(-2.8728, 42.9901)),
            entry("AMARA", at(-1.9862, 43.2977)),
            entry("ANORGA", at(-1.9970, 43.2956)),
            entry("ARITZETA", at(-2.0326, 43.2864)),
            entry("BEHOBIA", at(-1.7530, 43.3400)),
            entry("HENDAIA", at(-1.7760, 43.3590)),
            entry("MADRID", at(-3.7038, 40.4168)),
            entry("ZARAGOZA", at(-0.8891, 41.6488)),
            entry("SANTANDER", at(-3.8044, 43.4623)),
            entry("BURGOS", at(-3.6970, 42.3439)),
            entry("LOGRONO", at(-2.4450, 42.4627)),
            entry("PAMPLONA", at(-1.6440, 42.8125)),
            entry("HARO", at(-2.8470, 42.5780)),
            entry("MIRANDA DE EBRO", at(-2.9470, 42.6860)),
            entry("ALTSASU", at(-2.1670, 42.8990)),
            entry("LUMBIER", at(-1.3060, 42.6520)),
            entry("SANTONA", at(-3.4550, 43.4430)),
            entry("TRESPADERNE", at(-3.3900, 42.7970)));

    /** Other names for a place: in Basque or Spanish, a province for its capital, a country for its border town. */
    static final Map<String, String> ALIASES = Map.ofEntries(
            entry("BILBO", "BILBAO"),
            entry("BIZKAIA", "BILBAO"),
            entry("VIZCAYA", "BILBAO"),
            entry("GIPUZKOA", "DONOSTIA"),
            entry("GUIPUZCOA", "DONOSTIA"),
            entry("ARABA", "VITORIA GASTEIZ"),
            entry("ALAVA", "VITORIA GASTEIZ"),
            entry("IRUNA", "PAMPLONA"),
            entry("NAVARRA", "PAMPLONA"),
            entry("NAFARROA", "PAMPLONA"),
            entry("CANTABRIA", "SANTANDER"),
            entry("MIRANDA", "MIRANDA DE EBRO"),
            entry("ALSASUA", "ALTSASU"),
            entry("FRANCIA", "HENDAIA"),
            entry("FRANTZIA", "HENDAIA"),
            entry("FRANCE", "HENDAIA"),
            entry("HENDAYA", "HENDAIA"),
            entry("AEROPUERTO DE LOIU", "LOIU"));

    /** {@code EIBAR (POR MALTZAGA)}, {@code KURTXES(BERANGO)}: a destination and a place on the way. */
    private static final Pattern VIA = Pattern.compile("^(.*?)\\s*\\(\\s*(?:POR\\s+)?(.*?)\\s*\\)\\s*$");

    private final Map<String, Coordinate> places;

    private Destinations(Map<String, Coordinate> places) {
        this.places = places;
    }

    /**
     * @param towns the municipalities of the history; a bilingual name is also known by each half
     *     ({@code Donostia / San Sebastián}, {@code Vitoria-Gasteiz})
     */
    static Destinations of(List<TownLocation> towns) {
        Map<String, Coordinate> places = new HashMap<>(PLACES);
        for (TownLocation town : towns) {
            places.putIfAbsent(fold(town.name()), at(town.longitude(), town.latitude()));
        }
        // Halves only after every whole name, so that half of one name never hides another town.
        for (TownLocation town : towns) {
            for (String half : town.name().split("[/-]")) {
                String folded = fold(half);
                if (!folded.isEmpty()) {
                    places.putIfAbsent(folded, at(town.longitude(), town.latitude()));
                }
            }
        }
        ALIASES.forEach((alias, name) -> {
            Coordinate place = places.get(name);
            if (place != null) {
                places.putIfAbsent(alias, place);
            }
        });
        return new Destinations(Map.copyOf(places));
    }

    /** What the feed's destination says; empty when it names nothing that can be placed. */
    Optional<Destination> read(@Nullable String named) {
        if (named == null) {
            return Optional.empty();
        }
        String folded = fold(named);
        if (folded.isEmpty()) {
            return Optional.empty();
        }
        if (BOTH_WAYS.contains(folded)) {
            return Optional.of(new Way(TravelDirection.BOTH));
        }
        String first = folded.split(" ", 2)[0];
        if (INCREASING.contains(first)) {
            return Optional.of(new Way(TravelDirection.INCREASING));
        }
        if (DECREASING.contains(first)) {
            return Optional.of(new Way(TravelDirection.DECREASING));
        }
        for (String candidate : candidates(named)) {
            Coordinate place = places.get(candidate);
            if (place != null) {
                return Optional.of(new Place(candidate, place));
            }
        }
        return Optional.empty();
    }

    /** The whole name, then the place on the way, then each half of a name with a slash or a hyphen. */
    private static List<String> candidates(String named) {
        List<String> names = new ArrayList<>();
        Matcher via = VIA.matcher(named.toUpperCase(Locale.ROOT));
        if (via.matches()) {
            names.add(via.group(1));
            names.add(via.group(2));
        } else {
            names.add(named);
        }
        List<String> candidates = new ArrayList<>();
        for (String name : names) {
            candidates.add(fold(name));
            for (String half : name.split("[/-]")) {
                candidates.add(fold(half));
            }
        }
        return candidates.stream().filter(name -> !name.isEmpty()).distinct().toList();
    }

    /** Upper case, without accents and with single spaces for anything else: {@code Irún} is {@code IRUN}. */
    static String fold(String text) {
        String plain = Normalizer.normalize(text, Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return plain.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]+", " ").strip();
    }

    private static Coordinate at(double longitude, double latitude) {
        return new Coordinate(longitude, latitude);
    }
}
