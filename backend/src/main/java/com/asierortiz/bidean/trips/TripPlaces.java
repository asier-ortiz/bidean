package com.asierortiz.bidean.trips;

import com.asierortiz.bidean.courses.RoadCourses;
import com.asierortiz.bidean.feeds.FeedPlace;
import com.asierortiz.bidean.towns.Town;
import com.asierortiz.bidean.towns.TownAreas;
import com.asierortiz.bidean.trips.Place.PlaceTown;
import java.text.Normalizer;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.concurrent.atomic.AtomicReference;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;

/**
 * The places a drive may start or end at: the cities, towns, villages and hamlets the roads' import
 * brings from OpenStreetMap, each with the municipality it lies in and a slug of its own. Put
 * together from what the two imports hold, and again when either changes.
 */
@Component
class TripPlaces {

    /** Fewer letters than this find nothing: one letter is the start of hundreds of names. */
    static final int FEWEST_LETTERS = 2;

    /**
     * What was put together is looked at again after this long, whatever the imports say: the
     * municipalities' limits may have been imported anew with as many of them as before.
     */
    static final Duration LOOKED_AT_AGAIN_AFTER = Duration.ofHours(1);

    private static final Comparator<Entry> LARGEST_FIRST =
            Comparator.comparing((Entry entry) -> entry.place().kind()).thenComparing(entry -> entry.folded());

    private final RoadCourses courses;
    private final TownAreas towns;
    private final Clock clock;
    private final AtomicReference<Index> index = new AtomicReference<>(Index.EMPTY);

    TripPlaces(RoadCourses courses, TownAreas towns, Clock clock) {
        this.courses = courses;
        this.towns = towns;
        this.clock = clock;
    }

    /** The place that goes by a slug. */
    Optional<Place> find(String slug) {
        return Optional.ofNullable(current().bySlug().get(slug)).map(Entry::place);
    }

    /**
     * The places with a word that starts with what was typed, whatever its case and accents: those
     * that are called just that first, then those whose name starts with it, the largest first among
     * each. Either name of a bilingual one counts ({@code salva} finds Agurain/Salvatierra).
     */
    List<Place> search(String typed, int limit) {
        String start = fold(typed).replaceAll("[^a-z0-9]+", " ").strip();
        if (start.length() < FEWEST_LETTERS) {
            return List.of();
        }
        List<Entry> exact = new ArrayList<>();
        List<Entry> first = new ArrayList<>();
        List<Entry> within = new ArrayList<>();
        for (Entry entry : current().entries()) {
            String name = entry.words();
            if (name.equals(start)) {
                exact.add(entry);
            } else if (name.startsWith(start)) {
                first.add(entry);
            } else if (name.contains(" " + start)) {
                within.add(entry);
            }
        }
        List<Place> found = new ArrayList<>();
        for (List<Entry> group : List.of(exact, first, within)) {
            group.sort(LARGEST_FIRST);
            for (Entry entry : group) {
                if (found.size() == limit) {
                    return found;
                }
                found.add(entry.place());
            }
        }
        return found;
    }

    private Index current() {
        Index held = index.get();
        List<FeedPlace> places = courses.places();
        int municipalities = towns.all().size();
        Instant now = clock.instant();
        // The same list until the roads are imported again: asking whether it is the same one is enough.
        if (held.from() == places
                && held.municipalities() == municipalities
                && held.at().plus(LOOKED_AT_AGAIN_AFTER).isAfter(now)) {
            return held;
        }
        Index built = build(places, municipalities, now);
        index.set(built);
        return built;
    }

    private Index build(List<FeedPlace> places, int municipalities, Instant now) {
        List<Raw> raws = new ArrayList<>();
        for (FeedPlace place : places) {
            String base = slug(place.name());
            if (!base.isEmpty()) {
                raws.add(new Raw(
                        place,
                        towns.crossedBy(place.location()).stream().findFirst().orElse(null),
                        base));
            }
        }
        // In an order of their own, so that the same places always come out with the same slugs.
        raws.sort(Comparator.comparing(Raw::base)
                .thenComparing(raw -> raw.place().kind())
                .thenComparing(raw -> raw.place().location().getX())
                .thenComparing(raw -> raw.place().location().getY()));
        Map<String, List<Raw>> namesakes = new TreeMap<>();
        raws.forEach(raw ->
                namesakes.computeIfAbsent(raw.base(), any -> new ArrayList<>()).add(raw));

        Set<String> taken = new HashSet<>(namesakes.keySet());
        Map<String, Entry> bySlug = new HashMap<>();
        List<Entry> entries = new ArrayList<>();
        namesakes.forEach((base, sharing) -> {
            Raw plain = plain(base, sharing);
            for (Raw raw : sharing) {
                String slug = raw == plain ? base : own(raw, taken);
                Entry entry = new Entry(
                        place(raw, slug),
                        fold(raw.place().name()),
                        words(raw.place().name()));
                entries.add(entry);
                bySlug.put(slug, entry);
            }
        });
        return new Index(places, municipalities, now, List.copyOf(entries), Map.copyOf(bySlug));
    }

    /**
     * Which of the places of one name keeps the plain slug: the only one, or the one its municipality
     * is named after (Ibarra, the town in Gipuzkoa, among six places called so), or else the one larger
     * than all the others. None when nothing sets one apart.
     */
    private static @Nullable Raw plain(String base, List<Raw> sharing) {
        if (sharing.size() == 1) {
            return sharing.getFirst();
        }
        List<Raw> capitals = sharing.stream()
                .filter(raw -> raw.town() != null && raw.town().slug().equals(base))
                .toList();
        if (capitals.size() == 1) {
            return capitals.getFirst();
        }
        // Sorted by kind: the first is the largest, alone when the next is of a smaller kind.
        return sharing.get(0).place().kind() != sharing.get(1).place().kind() ? sharing.getFirst() : null;
    }

    /** A slug no other place has: the name and the municipality's, with a number where two share both. */
    private static String own(Raw raw, Set<String> taken) {
        String wished = raw.town() == null || raw.town().slug().equals(raw.base())
                ? raw.base()
                : raw.base() + "-" + raw.town().slug();
        String slug = wished;
        for (int number = 2; !taken.add(slug); number++) {
            slug = wished + "-" + number;
        }
        return slug;
    }

    private static Place place(Raw raw, String slug) {
        Town town = raw.town();
        return new Place(
                slug,
                raw.place().name(),
                Place.Kind.valueOf(raw.place().kind().name()),
                town == null ? null : new PlaceTown(town.slug(), town.name()),
                town == null ? null : town.province(),
                round(raw.place().location().getX()),
                round(raw.place().location().getY()));
    }

    /** To a metre or so. */
    private static double round(double degrees) {
        return Math.round(degrees * 1e5) / 1e5;
    }

    /** A name as a slug, as a town's is written: lower case, without accents, hyphens for everything else. */
    static String slug(String name) {
        return fold(name).replaceAll("[^a-z0-9]+", "-").replaceAll("^-|-$", "");
    }

    /** A name as it is searched: its words, in lower case and without accents, a space between them. */
    private static String words(String name) {
        return fold(name).replaceAll("[^a-z0-9]+", " ").strip();
    }

    private static String fold(String name) {
        return Normalizer.normalize(name, Normalizer.Form.NFD)
                .replaceAll("\\p{M}", "")
                .toLowerCase(Locale.ROOT);
    }

    private record Raw(FeedPlace place, @Nullable Town town, String base) {}

    /**
     * @param folded the name in lower case and without accents, to sort by
     * @param words the same with a space for everything that is no letter or digit, to search in
     */
    private record Entry(Place place, String folded, String words) {}

    /**
     * @param from the places it was put together from
     * @param municipalities how many municipalities there were then
     */
    private record Index(
            List<FeedPlace> from, int municipalities, Instant at, List<Entry> entries, Map<String, Entry> bySlug) {

        static final Index EMPTY = new Index(List.of(), -1, Instant.EPOCH, List.of(), Map.of());
    }
}
