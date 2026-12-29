package com.asierortiz.bidean.feeds.osm;

import com.asierortiz.bidean.feeds.FeedPlace;
import com.asierortiz.bidean.feeds.FeedRoadWay;
import com.asierortiz.bidean.feeds.FeedUnavailableException;
import com.asierortiz.bidean.feeds.RoadCourseFeed;
import com.asierortiz.bidean.feeds.osm.OverpassClient.Element;
import com.asierortiz.bidean.feeds.osm.OverpassClient.OverpassResult;
import com.asierortiz.bidean.feeds.osm.OverpassClient.Position;
import com.asierortiz.bidean.shared.RoadCode;
import java.util.ArrayList;
import java.util.Arrays;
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

    /** Every populated place of the Basque Country with a name, and every district of one. */
    static final String PLACES = """
            [out:json][timeout:120];
            area["ISO3166-2"="ES-PV"]->.euskadi;
            node["place"~"^(city|town|village|hamlet|suburb|quarter|neighbourhood)$"]["name"](area.euskadi);
            out;
            """;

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
        List<FeedPlace> places = new ArrayList<>();
        for (Element element : query(PLACES).elements()) {
            Map<String, String> tags = element.tags();
            Double lat = element.lat();
            Double lon = element.lon();
            if (!"node".equals(element.type()) || tags == null || lat == null || lon == null) {
                continue;
            }
            String name = tags.getOrDefault("name", "").strip();
            FeedPlace.Kind kind = kind(tags.get("place"));
            if (name.isEmpty() || kind == null) {
                continue;
            }
            String written = OtherNames.unspaced(name);
            places.add(new FeedPlace(
                    written,
                    kind,
                    WGS84.createPoint(new Coordinate(lon, lat)),
                    OtherNames.in(tags, written, OtherNames.OF_A_PLACE)));
        }
        return places;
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
