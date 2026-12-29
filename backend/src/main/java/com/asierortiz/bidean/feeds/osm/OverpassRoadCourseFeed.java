package com.asierortiz.bidean.feeds.osm;

import com.asierortiz.bidean.feeds.FeedPlace;
import com.asierortiz.bidean.feeds.FeedRoadWay;
import com.asierortiz.bidean.feeds.FeedUnavailableException;
import com.asierortiz.bidean.feeds.RoadCourseFeed;
import com.asierortiz.bidean.feeds.osm.OverpassClient.Bounds;
import com.asierortiz.bidean.feeds.osm.OverpassClient.Element;
import com.asierortiz.bidean.feeds.osm.OverpassClient.OverpassResult;
import com.asierortiz.bidean.feeds.osm.OverpassClient.Position;
import com.asierortiz.bidean.shared.RoadCode;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.PrecisionModel;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClientException;

/**
 * Reads from OpenStreetMap, through Overpass, every way of a road with a code in the Basque Country:
 * the carriageways of motorways down to local roads, without slip roads (which carry no road's code)
 * nor paths. A way's {@code ref} may name several roads that share it ({@code N-1;A-15}).
 */
@Component
class OverpassRoadCourseFeed implements RoadCourseFeed {

    /** The Basque Country by its ISO 3166-2 code, and the classes of road that carry road codes. */
    static final String QUERY = """
            [out:json][timeout:300];
            area["ISO3166-2"="ES-PV"]->.euskadi;
            way["highway"~"^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|road)$"]["ref"](area.euskadi);
            out tags geom;
            """;

    /**
     * Every populated place of the Basque Country with a name, and every district of one; and what
     * people drive to that is neither, each with the box it lies within: the airports with a code for
     * passengers' flights and their terminals, the hospitals, the universities and the industrial land
     * with a name.
     */
    static final String PLACES = """
            [out:json][timeout:120];
            area["ISO3166-2"="ES-PV"]->.euskadi;
            node["place"~"^(city|town|village|hamlet|suburb|quarter|neighbourhood)$"]["name"](area.euskadi);
            out;
            (
              nwr["aeroway"="aerodrome"]["iata"]["name"](area.euskadi);
              nwr["aeroway"="terminal"](area.euskadi);
              nwr["amenity"="hospital"]["name"](area.euskadi);
              nwr["amenity"="university"]["name"](area.euskadi);
              nwr["landuse"="industrial"]["name"](area.euskadi);
            );
            out bb tags;
            """;

    /**
     * A university this far across or more is a campus, grounds of its own that a drive ends at: the
     * three of the public university and Deusto's are, and a faculty in a street of a city is not.
     */
    static final double CAMPUS_ACROSS_METRES = 300;

    /**
     * Industrial land this far across or more is an estate, a port or a plant as large as one. Less is
     * a workshop or a warehouse with its name on the map, of which there are hundreds.
     */
    static final double ESTATE_ACROSS_METRES = 500;

    private static final double METRES_PER_DEGREE = 111_195;

    private static final GeometryFactory WGS84 = new GeometryFactory(new PrecisionModel(), 4326);

    private final OverpassDownloader downloader;

    OverpassRoadCourseFeed(OverpassDownloader downloader) {
        this.downloader = downloader;
    }

    @Override
    public List<FeedRoadWay> ways() {
        OverpassResult result = query(QUERY);
        List<FeedRoadWay> ways = new ArrayList<>();
        for (Element element : result.elements()) {
            Map<String, String> tags = element.tags();
            List<Position> positions = element.geometry();
            if (!"way".equals(element.type()) || tags == null || positions == null || positions.size() < 2) {
                continue;
            }
            Coordinate[] coordinates = positions.stream()
                    .map(position -> new Coordinate(position.lon(), position.lat()))
                    .toArray(Coordinate[]::new);
            var line = WGS84.createLineString(coordinates);
            Arrays.stream(tags.getOrDefault("ref", "").split(";"))
                    .map(RoadCode::parse)
                    .flatMap(java.util.Optional::stream)
                    .distinct()
                    .forEach(road -> ways.add(new FeedRoadWay(road, element.id(), line)));
        }
        return ways;
    }

    @Override
    public List<FeedPlace> places() {
        List<Element> elements = query(PLACES).elements();
        List<Element> terminals = elements.stream()
                .filter(element -> element.tags() != null
                        && "terminal".equals(element.tags().get("aeroway"))
                        && element.bounds() != null)
                .toList();
        List<FeedPlace> places = new ArrayList<>();
        for (Element element : elements) {
            Map<String, String> tags = element.tags();
            if (tags == null) {
                continue;
            }
            String name = tags.getOrDefault("name", "").strip();
            FeedPlace.Kind kind = "node".equals(element.type()) ? kind(tags.get("place")) : null;
            if (kind == null) {
                kind = drivenTo(element, tags);
            }
            Coordinate at = kind == FeedPlace.Kind.AIRPORT ? terminal(element, terminals) : middle(element);
            if (name.isEmpty() || kind == null || at == null) {
                continue;
            }
            String written = OtherNames.unspaced(name);
            places.add(new FeedPlace(
                    written, kind, WGS84.createPoint(at), OtherNames.in(tags, written, OtherNames.OF_A_PLACE)));
        }
        return places;
    }

    /**
     * What kind of somewhere to drive to an element is, by its tags and its size: none for a place
     * people live in, and for a university or industrial land too small to be a campus or an estate.
     */
    private static FeedPlace.@Nullable Kind drivenTo(Element element, Map<String, String> tags) {
        if (tags.containsKey("place")) {
            return null;
        }
        if ("aerodrome".equals(tags.get("aeroway")) && tags.containsKey("iata")) {
            return FeedPlace.Kind.AIRPORT;
        }
        if ("hospital".equals(tags.get("amenity"))) {
            return FeedPlace.Kind.HOSPITAL;
        }
        if ("university".equals(tags.get("amenity")) && across(element) >= CAMPUS_ACROSS_METRES) {
            return FeedPlace.Kind.CAMPUS;
        }
        if ("industrial".equals(tags.get("landuse")) && across(element) >= ESTATE_ACROSS_METRES) {
            return FeedPlace.Kind.INDUSTRIAL;
        }
        return null;
    }

    /**
     * Where a drive to an airport ends: at its terminal, the largest of those within its grounds, and
     * not in the middle of them, which is its runway. From the middle of Bilbao's the nearest road is
     * a lane on the far side from the terminal, and a drive from there takes none of the airport's own
     * road, the N-633.
     */
    private static @Nullable Coordinate terminal(Element airport, List<Element> terminals) {
        Bounds grounds = airport.bounds();
        return terminals.stream()
                .filter(terminal -> grounds != null && within(grounds, middle(terminal)))
                .max(Comparator.comparingDouble(OverpassRoadCourseFeed::across))
                .map(OverpassRoadCourseFeed::middle)
                .orElseGet(() -> middle(airport));
    }

    /** Where an element is: a node at its own position, anything else in the middle of its box. */
    private static @Nullable Coordinate middle(Element element) {
        if (element.lat() != null && element.lon() != null) {
            return new Coordinate(element.lon(), element.lat());
        }
        Bounds box = element.bounds();
        return box == null
                ? null
                : new Coordinate((box.minlon() + box.maxlon()) / 2, (box.minlat() + box.maxlat()) / 2);
    }

    /** From one corner of an element's box to the other, in metres; nothing for a node. */
    private static double across(Element element) {
        Bounds box = element.bounds();
        if (box == null) {
            return 0;
        }
        double east = (box.maxlon() - box.minlon()) * Math.cos(Math.toRadians((box.minlat() + box.maxlat()) / 2));
        return Math.hypot(east, box.maxlat() - box.minlat()) * METRES_PER_DEGREE;
    }

    private static boolean within(Bounds box, @Nullable Coordinate point) {
        return point != null
                && point.getX() >= box.minlon()
                && point.getX() <= box.maxlon()
                && point.getY() >= box.minlat()
                && point.getY() <= box.maxlat();
    }

    private OverpassResult query(String query) {
        try {
            return downloader.query(query);
        } catch (RestClientException e) {
            throw new FeedUnavailableException("OpenStreetMap (Overpass) unavailable", e);
        }
    }

    private static FeedPlace.@Nullable Kind kind(@Nullable String place) {
        if (place == null) {
            return null;
        }
        try {
            return FeedPlace.Kind.valueOf(place.toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            return null;
        }
    }
}
