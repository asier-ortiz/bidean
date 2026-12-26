package com.asierortiz.bidean.incidents;

import com.asierortiz.bidean.history.KilometreIndex;
import com.asierortiz.bidean.towns.Town;
import com.asierortiz.bidean.towns.TownAreas;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Stream;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.LineString;
import org.springframework.stereotype.Component;

/**
 * Where an incident is, in the words the pages use: the towns it lies in, and the municipality and the
 * destination the feed names under the name each one's own page goes by. The API's answers and the
 * events that tell of an incident say it alike.
 */
@Component
class IncidentPlaces {

    private final TownAreas towns;
    private final KilometreIndex kilometres;
    private final TravelDirections directions;

    IncidentPlaces(TownAreas towns, KilometreIndex kilometres, TravelDirections directions) {
        this.towns = towns;
        this.kilometres = kilometres;
        this.directions = directions;
    }

    /**
     * The incident as its opening is told, and as it is told to whoever asks what is in force: which
     * way along the road it concerns, the destination the feed names and the town it is in.
     */
    IncidentOpened opened(Incident incident) {
        return incident.openedEvent(directions.of(incident), asItIsCalled(incident.direction()), town(incident));
    }

    /**
     * A municipality under the name its own page gives it: the feed writes Donostia-San Sebastián for
     * what the municipal limits call Donostia/San Sebastián. A name no municipality goes by stays as
     * the feed wrote it.
     *
     * <p>So does the place an incident's direction names, when it is a municipality: the feed's
     * {@code IRÚN} read "Sentido Irún" on a card that placed the incident in Irun.
     */
    @Nullable String asItIsCalled(@Nullable String municipality) {
        if (municipality == null) {
            return null;
        }
        return towns.named(municipality).map(Town::name).orElse(municipality);
    }

    /**
     * The towns an incident is in: those its position lies in or its stretch runs through, and the one
     * the feed names. The feed names one for a third of the incidents, and one only for works that
     * cross several; an incident it gives no position for is in the town it names, if any.
     *
     * <p>An incident left off the map, because its kilometre point lies away from what OpenStreetMap
     * maps of its road, is in the town that kilometre point is in: on 18 Dec 2026 a landslide at km 33
     * of the BI-3144, whose mapped course ends at km 32, belonged to no town, while the official post
     * of that kilometre stands in Gatika, the town the Traffic Directorate's own page gives it. A point
     * too far from a road to draw an incident on is near enough to tell the town.
     *
     * @param geometry the best position known of the incident, which may be more than the feed gave
     */
    List<Town> towns(Incident incident, @Nullable Geometry geometry) {
        Set<Town> in = new LinkedHashSet<>();
        if (geometry != null) {
            in.addAll(towns.crossedBy(geometry));
        } else if (incident.road() != null && incident.kmFrom() != null) {
            Stream.of(incident.kmFrom(), incident.kmTo())
                    .filter(Objects::nonNull)
                    .flatMap(km -> kilometres.locate(incident.road(), km).stream())
                    .flatMap(point -> towns.crossedBy(point).stream())
                    .forEach(in::add);
        }
        String named = incident.municipality();
        if (named != null) {
            towns.named(named).ifPresent(in::add);
        }
        return List.copyOf(in);
    }

    /**
     * The one town a notice names. The publisher's word comes first, as it does where a point falls a
     * few metres across a limit; without it, the town the incident lies in, and for a stretch the one
     * it starts in: the towns a stretch crosses come by name, and the first of them by the alphabet
     * says nothing of where the stretch is.
     */
    private @Nullable String town(Incident incident) {
        String named = incident.municipality();
        Optional<Town> said = named == null ? Optional.empty() : towns.named(named);
        if (said.isPresent()) {
            return said.get().name();
        }
        if (incident.geometry() instanceof LineString stretch && !stretch.isEmpty()) {
            Optional<Town> start =
                    towns.crossedBy(stretch.getStartPoint()).stream().findFirst();
            if (start.isPresent()) {
                return start.get().name();
            }
        }
        return towns(incident, incident.geometry()).stream()
                .findFirst()
                .map(Town::name)
                .orElse(null);
    }
}
