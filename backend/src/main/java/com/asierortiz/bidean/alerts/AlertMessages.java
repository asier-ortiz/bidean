package com.asierortiz.bidean.alerts;

import com.asierortiz.bidean.incidents.IncidentOpened;
import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.TravelDirection;
import java.time.Instant;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.stream.Collectors;
import java.util.stream.Stream;
import org.jspecify.annotations.Nullable;

/**
 * The notification texts, in the language each subscription chose. Few enough to live here rather than
 * in resource bundles; the web app's own translations are where the rest of the wording is, and what
 * is said here of a place, a kilometre or a direction is said as the web says it.
 */
final class AlertMessages {

    private AlertMessages() {}

    private static final Map<String, Map<IncidentType, String>> TYPES = Map.of(
            "es",
            Map.of(
                    IncidentType.ACCIDENT, "Accidente",
                    IncidentType.BREAKDOWN, "Avería",
                    IncidentType.OBSTRUCTION, "Obstáculo",
                    IncidentType.ROADWORKS, "Obras",
                    IncidentType.EVENT, "Evento",
                    IncidentType.WEATHER, "Aviso meteorológico",
                    IncidentType.CONGESTION, "Retención",
                    IncidentType.CLOSURE, "Restricción",
                    IncidentType.OTHER, "Incidencia"),
            "eu",
            Map.of(
                    IncidentType.ACCIDENT, "Istripua",
                    IncidentType.BREAKDOWN, "Matxura",
                    IncidentType.OBSTRUCTION, "Oztopoa",
                    IncidentType.ROADWORKS, "Obrak",
                    IncidentType.EVENT, "Ekitaldia",
                    IncidentType.WEATHER, "Eguraldi-abisua",
                    IncidentType.CONGESTION, "Auto-ilara",
                    IncidentType.CLOSURE, "Murrizketa",
                    IncidentType.OTHER, "Gorabehera"),
            "en",
            Map.of(
                    IncidentType.ACCIDENT, "Accident",
                    IncidentType.BREAKDOWN, "Breakdown",
                    IncidentType.OBSTRUCTION, "Obstruction",
                    IncidentType.ROADWORKS, "Roadworks",
                    IncidentType.EVENT, "Event",
                    IncidentType.WEATHER, "Weather warning",
                    IncidentType.CONGESTION, "Queue",
                    IncidentType.CLOSURE, "Restriction",
                    IncidentType.OTHER, "Incident"));

    private static final Map<String, String> ROAD_PATHS = Map.of("es", "carretera", "eu", "errepidea", "en", "road");

    private static final DateTimeFormatter HOUR = DateTimeFormatter.ofPattern("HH:mm");

    static String type(String lang, IncidentType type) {
        return TYPES.getOrDefault(lang, TYPES.get("es")).get(type);
    }

    /** "Accidente en la AP-68", "Istripua: AP-68", "Accident on the AP-68". */
    static String opened(String lang, IncidentType type, String road) {
        return switch (lang) {
            case "eu" -> type(lang, type) + ": " + road;
            case "en" -> type(lang, type) + " on the " + road;
            default -> type(lang, type) + " en la " + road;
        };
    }

    /** "Cortada la BI-626: obras", "BI-626 itxita: obrak", "BI-626 closed: roadworks". */
    static String closed(String lang, IncidentType type, String road) {
        String what = type(lang, type).toLowerCase(Locale.ROOT);
        return switch (lang) {
            case "eu" -> road + " itxita: " + what;
            case "en" -> road + " closed: " + what;
            default -> "Cortada la " + road + ": " + what;
        };
    }

    /** "Despejado en la AP-68: accidente", "Garbi AP-68n: istripua", "Clear on the AP-68: accident". */
    static String cleared(String lang, IncidentType type, String road) {
        String what = type(lang, type).toLowerCase(Locale.ROOT);
        return switch (lang) {
            case "eu" -> "Garbi " + road + ": " + what;
            case "en" -> "Clear on the " + road + ": " + what;
            default -> "Despejado en la " + road + ": " + what;
        };
    }

    /**
     * What is known when an incident clears: that the publisher has withdrawn it, which is not always
     * when the road cleared.
     */
    static String clearedBody(String lang) {
        return switch (lang) {
            case "eu" -> "Ez da jada Trafikoaren datuetan ageri";
            case "en" -> "No longer in the Traffic Directorate's data";
            default -> "Ya no figura en los datos de Tráfico";
        };
    }

    static String test(String lang) {
        return switch (lang) {
            case "eu" -> "Jakinarazpenak aktibatuta daude";
            case "en" -> "Alerts are on";
            default -> "Las notificaciones están activadas";
        };
    }

    static String testBody(String lang) {
        return switch (lang) {
            case "eu" -> "Horrela iritsiko zaizkizu jarraitzen dituzun errepideetako gorabeherak.";
            case "en" -> "This is how incidents on the roads you follow will reach you.";
            default -> "Así te llegarán las incidencias de las carreteras que sigues.";
        };
    }

    /**
     * What is left once a browser has been told of a few at once, in one notification: "Tus carreteras:
     * 2 incidencias más".
     */
    static String more(String lang, int count) {
        return switch (lang) {
            case "eu" ->
                count == 1
                        ? "Zure errepideak: beste gorabehera bat"
                        : "Zure errepideak: beste " + count + " gorabehera";
            case "en" -> "Your roads: " + count + (count == 1 ? " more incident" : " more incidents");
            default -> "Tus carreteras: " + count + (count == 1 ? " incidencia más" : " incidencias más");
        };
    }

    /**
     * Where an incident is, which way and since when: "Zarautz, km 30 · sentido Bilbao · desde las
     * 07:12". Each part is there when it is known, and the hour only of what began today: a
     * notification is read at once, and a road closed since the third of the month says so on its page.
     *
     * @param now the moment the notification is written, in the time zone its hours are told in
     */
    static String where(String lang, IncidentOpened incident, ZonedDateTime now) {
        return Stream.of(place(lang, incident), direction(lang, incident), since(lang, incident.validFrom(), now))
                .filter(Objects::nonNull)
                .collect(Collectors.joining(" · "));
    }

    /** "Zarautz, km 30": the town, which says more to most drivers, and the kilometre. */
    private static @Nullable String place(String lang, IncidentOpened incident) {
        String kilometres = kilometres(lang, incident);
        String town = incident.town();
        if (town == null) {
            return kilometres;
        }
        return kilometres == null ? town : town + ", " + kilometres;
    }

    /** "km 30", "km 19–22,5" or, on the slip roads of a junction, "enlace del km 10". */
    private static @Nullable String kilometres(String lang, IncidentOpened incident) {
        Double from = incident.kmFrom();
        if (from == null) {
            return null;
        }
        if (incident.junction()) {
            return switch (lang) {
                case "eu" -> number(lang, from) + ". km-ko lotunea";
                case "en" -> "junction at km " + number(lang, from);
                default -> "enlace del km " + number(lang, from);
            };
        }
        Double to = incident.kmTo();
        if (to == null || Math.abs(to - from) < 0.05) {
            return "km " + number(lang, from);
        }
        return "km " + number(lang, Math.min(from, to)) + "–" + number(lang, Math.max(from, to));
    }

    /** A kilometre point with a decimal at most: "30", "22,5", and "22.5" in English. */
    private static String number(String lang, double km) {
        double rounded = Math.round(km * 10) / 10.0;
        String text = rounded == Math.rint(rounded) ? Long.toString((long) rounded) : Double.toString(rounded);
        return "en".equals(lang) ? text : text.replace('.', ',');
    }

    /** "sentido Bilbao", or "ambos sentidos"; nothing when the feed names no destination. */
    private static @Nullable String direction(String lang, IncidentOpened incident) {
        if (incident.travelDirection() == TravelDirection.BOTH) {
            return switch (lang) {
                case "eu" -> "bi noranzkoetan";
                case "en" -> "both directions";
                default -> "ambos sentidos";
            };
        }
        String place = placeName(incident.towards());
        if (place == null) {
            return null;
        }
        return switch (lang) {
            case "eu" -> place + " aldera";
            case "en" -> "towards " + place;
            default -> "sentido " + place;
        };
    }

    /** "desde las 07:12", of what began today. */
    private static @Nullable String since(String lang, Instant validFrom, ZonedDateTime now) {
        ZonedDateTime began = validFrom.atZone(now.getZone());
        if (!began.toLocalDate().equals(now.toLocalDate())) {
            return null;
        }
        String hour = HOUR.format(began);
        return switch (lang) {
            case "eu" -> hour + (began.getHour() == 1 ? "etik" : "etatik");
            case "en" -> "since " + hour;
            default -> (began.getHour() == 1 ? "desde la " : "desde las ") + hour;
        };
    }

    private static final Pattern GLUED_BRACKET = Pattern.compile("(\\S)\\(");
    private static final Pattern GLUED_AFTER_BRACKET = Pattern.compile("\\)(\\p{L})");
    private static final Pattern FIRST_LETTERS = Pattern.compile("(^|[\\s\\-(/])(\\p{L})");
    private static final Pattern SMALL_WORDS = Pattern.compile("\\b(Por|De|Del|La|El|Y)\\b");

    /**
     * Feeds write place names in capitals ({@code VITORIA-GASTEIZ}, {@code MALABRIGO (POR ZALLA)});
     * those are told in title case. Names already in mixed case are kept as published. The same as the
     * web does with the names it shows ({@code placeName} in {@code core/incidents.ts}), so that a
     * notification and the card it opens name a place alike.
     */
    static @Nullable String placeName(@Nullable String name) {
        if (name == null || name.isBlank() || name.equals("Desconocida")) {
            return null;
        }
        // The feed sometimes glues a bracket to the name before it: "KURTXES(BERANGO)".
        String spaced = GLUED_AFTER_BRACKET
                .matcher(GLUED_BRACKET.matcher(name).replaceAll("$1 ("))
                .replaceAll(") $1");
        if (!spaced.equals(spaced.toUpperCase(Locale.ROOT))) {
            return spaced;
        }
        String titled = FIRST_LETTERS
                .matcher(spaced.toLowerCase(Locale.ROOT))
                .replaceAll(found ->
                        Matcher.quoteReplacement(found.group(1) + found.group(2).toUpperCase(Locale.ROOT)));
        return SMALL_WORDS
                .matcher(titled)
                .replaceAll(found -> Matcher.quoteReplacement(
                        found.start() == 0 ? found.group() : found.group().toLowerCase(Locale.ROOT)));
    }

    /** The road's page in the subscription's language, e.g. /eu/errepidea/ap-68. */
    static String roadUrl(String lang, String road) {
        return "/" + lang + "/" + ROAD_PATHS.getOrDefault(lang, "carretera") + "/" + road.toLowerCase(Locale.ROOT);
    }

    /**
     * The road's page with the incident's own card in view, e.g. /es/carretera/ap-68#incident-GUID_1:
     * there the page brings the card forward with its nearest camera, and says so if it has cleared.
     */
    static String incidentUrl(String lang, String road, String incidentId) {
        return roadUrl(lang, road) + "#incident-" + incidentId;
    }

    /** The home page in the subscription's language, where the followed roads are. */
    static String homeUrl(String lang) {
        return "/" + lang + "/";
    }
}
