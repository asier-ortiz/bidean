package com.asierortiz.bidean.alerts;

import com.asierortiz.bidean.shared.IncidentType;
import java.util.Map;
import org.jspecify.annotations.Nullable;

/**
 * The notification texts, in the language each subscription chose. Few enough to live here rather than
 * in resource bundles; the web app's own translations are where the rest of the wording is.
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
        String what = type(lang, type).toLowerCase(java.util.Locale.ROOT);
        return switch (lang) {
            case "eu" -> road + " itxita: " + what;
            case "en" -> road + " closed: " + what;
            default -> "Cortada la " + road + ": " + what;
        };
    }

    /** "Despejado en la AP-68: accidente", "Garbi AP-68n: istripua", "Clear on the AP-68: accident". */
    static String cleared(String lang, IncidentType type, String road) {
        String what = type(lang, type).toLowerCase(java.util.Locale.ROOT);
        return switch (lang) {
            case "eu" -> "Garbi " + road + ": " + what;
            case "en" -> "Clear on the " + road + ": " + what;
            default -> "Despejado en la " + road + ": " + what;
        };
    }

    static String test(String lang) {
        return switch (lang) {
            case "eu" -> "Abisuak aktibatuta daude";
            case "en" -> "Alerts are on";
            default -> "Los avisos están activados";
        };
    }

    static String testBody(String lang) {
        return switch (lang) {
            case "eu" -> "Horrela iritsiko zaizkizu jarraitzen dituzun errepideetako gorabeherak.";
            case "en" -> "This is how incidents on the roads you follow will reach you.";
            default -> "Así te llegarán las incidencias de las carreteras que sigues.";
        };
    }

    /** "km 30 · Tus carreteras": the kilometre, and the name the alert goes by. */
    static String body(@Nullable Double kmFrom, String alert) {
        if (kmFrom == null) {
            return alert;
        }
        String km = kmFrom == Math.floor(kmFrom)
                ? Long.toString(kmFrom.longValue())
                : kmFrom.toString().replace('.', ',');
        return "km " + km + " · " + alert;
    }

    /** The road's page in the subscription's language, e.g. /eu/errepidea/ap-68. */
    static String roadUrl(String lang, String road) {
        return "/" + lang + "/" + ROAD_PATHS.getOrDefault(lang, "carretera") + "/"
                + road.toLowerCase(java.util.Locale.ROOT);
    }

    /** The home page in the subscription's language, where the followed roads are. */
    static String homeUrl(String lang) {
        return "/" + lang + "/";
    }
}
