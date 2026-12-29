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
import java.util.Arrays;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.concurrent.atomic.AtomicReference;
import org.jspecify.annotations.Nullable;
import org.springframework.stereotype.Component;

/**
 * The places a drive may start or end at: the cities, towns, villages and hamlets the roads' import
 * brings from OpenStreetMap, the districts of them, and the airports, hospitals, campuses and
 * industrial estates, each with the municipality it lies in and a slug of its own. Put together from
 * what the two imports hold, and again when either changes.
 */
@Component
class TripPlaces {

    /** Fewer letters than this find nothing: one letter is the start of hundreds of names. */
    static final int FEWEST_LETTERS = 2;

    /**
     * Called just that, starting with it, with a later word that does, with a word for each one typed,
     * and holding it within a word.
     */
    private static final int WAYS_OF_FINDING = 5;

    /**
     * From this many letters, what was typed also finds the names that hold it past the start of a
     * word, after all the others: Rekalde is Errekaldeberri in Bilbao, and Retuerto is Errekaortu.
     * Fewer letters are within too many names to tell anything.
     */
    static final int LETTERS_TO_FIND_WITHIN_A_WORD = 4;

    /**
     * What was put together is looked at again after this long, whatever the imports say: the
     * municipalities' limits may have been imported anew with as many of them as before.
     */
    static final Duration LOOKED_AT_AGAIN_AFTER = Duration.ofHours(1);

    /**
     * A district called as another place of its municipality, and no farther from it than this, is that
     * place mapped twice. OpenStreetMap holds Abetxuko as a hamlet of Vitoria-Gasteiz and as a suburb
     * of it half a kilometre away, and Abando as a quarter of Bilbao and as a neighbourhood of it. Two
     * of one kind and one name farther apart are two places: the three neighbourhoods called La
     * Iglesia in Ayala/Aiara, each by the church of its own village.
     */
    static final double SAME_PLACE_WITHIN_METRES = 1000;

    /**
     * And one called as a place of another kind of its municipality is a part of that place when it is
     * no farther from it than this: San Ignazio, a quarter of Bilbao, and the neighbourhood of that
     * name two kilometres from where the quarter is mapped. Nothing would tell the two apart in a list.
     */
    static final double PART_OF_ITS_NAMESAKE_WITHIN_METRES = 3000;

    private static final double METRES_PER_DEGREE = 111_195;

    /**
     * The kinds in the order a list of what was found gives them: the places of their own from the
     * largest to the smallest, but for the hamlets, which the districts go before, and what is driven
     * to and not lived in. More people live in a district of a city than in a hamlet, and more drive
     * to a hospital or an estate, and so more look for one.
     */
    private static final List<Place.Kind> SOUGHT_FIRST = List.of(
            Place.Kind.CITY,
            Place.Kind.TOWN,
            Place.Kind.VILLAGE,
            Place.Kind.SUBURB,
            Place.Kind.QUARTER,
            Place.Kind.NEIGHBOURHOOD,
            Place.Kind.AIRPORT,
            Place.Kind.HOSPITAL,
            Place.Kind.CAMPUS,
            Place.Kind.INDUSTRIAL,
            Place.Kind.HAMLET);

    private static final Comparator<Entry> MOST_SOUGHT_FIRST = Comparator.comparing(
                    (Entry entry) -> SOUGHT_FIRST.indexOf(entry.place().kind()))
            .thenComparing(entry -> entry.folded());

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
     * that are called just that first, then those whose name starts with it, and among each the
     * cities, towns and villages first, then the districts, then the hamlets. Either name of a
     * bilingual one counts ({@code salva} finds Agurain/Salvatierra), and so does any other name a
     * place has, after the places that go by what was typed: {@code casco} finds Zazpikaleak, which
     * is Casco Viejo in Spanish. Then those with a word for each one typed, whatever lies between
     * them: {@code hospital cruces} finds the Hospital Universitario de Cruces. Last come those
     * with what was typed past the start of a word, once it is {@link #LETTERS_TO_FIND_WITHIN_A_WORD}
     * letters long: {@code rekalde} finds Errekaldeberri.
     */
    List<Place> search(String typed, int limit) {
        String start = fold(typed).replaceAll("[^a-z0-9]+", " ").strip();
        if (start.length() < FEWEST_LETTERS) {
            return List.of();
        }
        // Called just that, starting with it, and so on down to holding it within a word: each time
        // by the name a place goes by first, and then by another it has. Some of those are
        // old titles of a municipality, with words that half the map shares (San Julián de Musques).
        List<List<Entry>> groups = new ArrayList<>();
        for (int group = 0; group < 2 * WAYS_OF_FINDING; group++) {
            groups.add(new ArrayList<>());
        }
        String[] typedWords = start.split(" ");
        for (Entry entry : current().entries()) {
            int best = groups.size();
            for (int index = 0; index < entry.names().size(); index++) {
                int how = how(entry.names().get(index), start, typedWords);
                if (how < WAYS_OF_FINDING) {
                    best = Math.min(best, 2 * how + (index == 0 ? 0 : 1));
                }
            }
            if (best < groups.size()) {
                groups.get(best).add(entry);
            }
        }
        List<Place> found = new ArrayList<>();
        for (List<Entry> group : groups) {
            group.sort(MOST_SOUGHT_FIRST);
            for (Entry entry : group) {
                if (found.size() == limit) {
                    return found;
                }
                found.add(entry.place());
            }
        }
        return found;
    }

    /**
     * How well what was typed finds a name, the lower the better: the name is just that, starts with
     * it, has a later word that does, has a word starting with each word typed in whatever order, or
     * holds it past the start of a word. {@link #WAYS_OF_FINDING} when none of them.
     */
    private static int how(String name, String start, String[] typedWords) {
        if (name.equals(start)) {
            return 0;
        }
        if (name.startsWith(start)) {
            return 1;
        }
        if (name.contains(" " + start)) {
            return 2;
        }
        String spaced = " " + name;
        if (typedWords.length > 1 && Arrays.stream(typedWords).allMatch(word -> spaced.contains(" " + word))) {
            return 3;
        }
        return start.length() >= LETTERS_TO_FIND_WITHIN_A_WORD && name.contains(start) ? 4 : WAYS_OF_FINDING;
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
            Town town = towns.crossedBy(place.location()).stream().findFirst().orElse(null);
            // Somewhere driven to with no municipality around it is a dock out in a bay, or lies beyond
            // the Basque Country: nothing would say where it is.
            if (!base.isEmpty() && (town != null || !place.kind().destination())) {
                raws.add(new Raw(place, town, base));
            }
        }
        // In an order of their own, so that the same places always come out with the same slugs: the
        // kinds as they came to be imported, so that a district takes no slug from a place of its own.
        raws.sort(Comparator.comparing(Raw::base)
                .thenComparing(raw -> raw.place().kind())
                .thenComparing(raw -> raw.place().location().getX())
                .thenComparing(raw -> raw.place().location().getY()));
        Map<String, List<Raw>> namesakes = new TreeMap<>();
        for (Raw raw : raws) {
            List<Raw> sharing = namesakes.computeIfAbsent(raw.base(), any -> new ArrayList<>());
            if (!mappedTwice(raw, sharing)) {
                sharing.add(raw);
            }
        }

        Set<String> taken = new HashSet<>(namesakes.keySet());
        Map<String, Entry> bySlug = new HashMap<>();
        List<Entry> entries = new ArrayList<>();
        namesakes.forEach((base, sharing) -> {
            Raw plain = plain(base, sharing);
            for (Raw raw : sharing) {
                String slug = raw == plain ? base : own(raw, taken);
                Place place = place(raw, slug);
                List<String> names = new ArrayList<>(List.of(words(place.name())));
                place.otherNames().forEach(other -> names.add(words(other)));
                Entry entry = new Entry(place, fold(place.name()), List.copyOf(names));
                entries.add(entry);
                bySlug.put(slug, entry);
            }
        });
        return new Index(places, municipalities, now, List.copyOf(entries), Map.copyOf(bySlug));
    }

    /**
     * Whether a district is a place already there under its name, mapped a second time: one of its own
     * municipality, as near as {@link #SAME_PLACE_WITHIN_METRES}, or of another kind and as near as
     * {@link #PART_OF_ITS_NAMESAKE_WITHIN_METRES}. The same goes for what is driven to and not lived
     * in: a hospital mapped as its grounds and as a point within them. The places of their own are
     * never taken for another: they were there before the rest, each with its slug.
     */
    private static boolean mappedTwice(Raw raw, List<Raw> sharing) {
        return !raw.place().kind().standsAlone()
                && sharing.stream()
                        .anyMatch(other -> Objects.equals(raw.town(), other.town())
                                && metres(raw.place(), other.place())
                                        <= (other.place().kind() == raw.place().kind()
                                                ? SAME_PLACE_WITHIN_METRES
                                                : PART_OF_ITS_NAMESAKE_WITHIN_METRES));
    }

    private static double metres(FeedPlace a, FeedPlace b) {
        double east = (a.location().getX() - b.location().getX())
                * Math.cos(Math.toRadians((a.location().getY() + b.location().getY()) / 2));
        double north = a.location().getY() - b.location().getY();
        return Math.hypot(east, north) * METRES_PER_DEGREE;
    }

    /**
     * Which of the places of one name keeps the plain slug: the only one, or the one its municipality
     * is named after (Ibarra, the town in Gipuzkoa, among six places called so), or else the one larger
     * than all the others, a place of its own before any district. None when nothing sets one apart.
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
                otherNames(raw.place()),
                Place.Kind.valueOf(raw.place().kind().name()),
                town == null ? null : new PlaceTown(town.slug(), town.name()),
                town == null ? null : town.province(),
                round(raw.place().location().getX()),
                round(raw.place().location().getY()));
    }

    /**
     * What else a place is called that its name does not already say: without the names that are its
     * own or one half of a bilingual one, however they are written, and each once.
     */
    private static List<String> otherNames(FeedPlace place) {
        Set<String> said = new HashSet<>(List.of(words(place.name())));
        for (String half : place.name().split("/")) {
            said.add(words(half));
        }
        return place.otherNames().stream()
                .filter(other -> said.add(words(other)))
                .toList();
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
     * @param names the name and each of the others, in lower case and without accents, with a space
     *     for everything that is no letter or digit: what is searched
     */
    private record Entry(Place place, String folded, List<String> names) {}

    /**
     * @param from the places it was put together from
     * @param municipalities how many municipalities there were then
     */
    private record Index(
            List<FeedPlace> from, int municipalities, Instant at, List<Entry> entries, Map<String, Entry> bySlug) {

        static final Index EMPTY = new Index(List.of(), -1, Instant.EPOCH, List.of(), Map.of());
    }
}
