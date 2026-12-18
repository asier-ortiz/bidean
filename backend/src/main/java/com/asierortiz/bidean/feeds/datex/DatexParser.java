package com.asierortiz.bidean.feeds.datex;

import static com.asierortiz.bidean.shared.IncidentType.ACCIDENT;
import static com.asierortiz.bidean.shared.IncidentType.BREAKDOWN;
import static com.asierortiz.bidean.shared.IncidentType.CLOSURE;
import static com.asierortiz.bidean.shared.IncidentType.CONGESTION;
import static com.asierortiz.bidean.shared.IncidentType.EVENT;
import static com.asierortiz.bidean.shared.IncidentType.OBSTRUCTION;
import static com.asierortiz.bidean.shared.IncidentType.OTHER;
import static com.asierortiz.bidean.shared.IncidentType.ROADWORKS;
import static com.asierortiz.bidean.shared.IncidentType.WEATHER;

import com.asierortiz.bidean.feeds.DatexSituation;
import com.asierortiz.bidean.feeds.DatexSnapshot;
import com.asierortiz.bidean.feeds.names.Municipalities;
import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.KilometrePoint;
import com.asierortiz.bidean.shared.RoadCode;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.time.Instant;
import java.time.OffsetDateTime;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.stream.Stream;
import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.parsers.ParserConfigurationException;
import org.jspecify.annotations.Nullable;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.PrecisionModel;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;
import org.xml.sax.SAXException;

/**
 * Reads a DATEX II v1.0 {@code SituationPublication} into {@link DatexSnapshot}s.
 *
 * <p>Only the handful of elements Bidean needs are read, by local name, from a DOM tree: the
 * publication is about 600 KB and is parsed every few minutes, so a generated binding of the whole
 * DATEX schema would be all cost and no benefit. External entities and DTDs are refused.
 */
final class DatexParser {

    static final String DATEX_NS = "http://datex2.eu/schema/1_0/1_0";

    private static final Logger log = LoggerFactory.getLogger(DatexParser.class);

    /** The element holding each record type's own sub-type, in the order they are looked for. */
    private static final List<String> DETAIL_ELEMENTS = List.of(
            "accidentType",
            "vehicleObstructionType",
            "obstructionType",
            "animalPresenceType",
            "roadMaintenanceType",
            "constructionWorkType",
            "publicEventType",
            "weatherRelatedRoadConditionType",
            "nonWeatherRelatedRoadConditionType",
            "poorEnvironmentType",
            "abnormalTrafficType",
            "roadOrCarriagewayOrLaneManagementType",
            "networkManagementType");

    private final GeometryFactory geometries = new GeometryFactory(new PrecisionModel(), 4326);

    DatexSnapshot parse(byte[] xml) {
        Document document = read(xml);
        Instant publishedAt = instant(text(document.getDocumentElement(), "publicationTime"))
                .orElseThrow(() -> new IllegalArgumentException("DATEX publication without a publicationTime"));

        List<DatexSituation> situations = new ArrayList<>();
        for (Element situation :
                elements(document.getElementsByTagNameNS(DATEX_NS, "situation")).toList()) {
            // A few situations repeat an identical record; the first one describes the situation.
            Element record = (Element) situation
                    .getElementsByTagNameNS(DATEX_NS, "situationRecord")
                    .item(0);
            if (record == null) {
                continue;
            }
            try {
                situations.add(situation(situation.getAttribute("id"), record));
            } catch (IllegalArgumentException | DateTimeParseException e) {
                log.warn("Skipping malformed DATEX situation {}: {}", situation.getAttribute("id"), e.getMessage());
            }
        }
        return new DatexSnapshot(publishedAt, situations);
    }

    private DatexSituation situation(String id, Element record) {
        String recordType = localName(record.getAttributeNS(XMLConstants.W3C_XML_SCHEMA_INSTANCE_NS_URI, "type"));
        Instant createdAt = instant(text(record, "situationRecordCreationTime"))
                .orElseThrow(() -> new IllegalArgumentException("no creation time"));
        List<KilometrePoint> kilometres = texts(record, "referencePointDistance")
                .map(metres -> KilometrePoint.ofMetres(Double.parseDouble(metres)))
                .flatMap(Optional::stream)
                .toList();
        Optional<String> roadName = text(record, "roadNumber").or(() -> tpegName(record, "linkName"));
        Optional<RoadCode> road = roadName.flatMap(RoadCode::parse);
        // A junction's slip roads go by the road and the junction's kilometre: that is where they are.
        Optional<JunctionRoad> junction = road.isPresent() ? Optional.empty() : roadName.flatMap(JunctionRoad::parse);
        KilometrePoint from =
                junction.map(JunctionRoad::km).orElse(kilometres.isEmpty() ? null : kilometres.getFirst());
        KilometrePoint to = junction.isEmpty()
                        && kilometres.size() > 1
                        && !kilometres.get(1).equals(from)
                ? kilometres.get(1)
                : null;

        return new DatexSituation(
                id,
                text(record, "situationRecordVersion").map(Integer::parseInt).orElse(1),
                createdAt,
                instant(text(record, "overallStartTime")).orElse(createdAt),
                instant(text(record, "overallEndTime")).orElse(null),
                classify(recordType, record),
                DETAIL_ELEMENTS.stream()
                        .map(element -> text(record, element))
                        .flatMap(Optional::stream)
                        .findFirst()
                        .orElse(decapitalize(recordType)),
                road.or(() -> junction.map(JunctionRoad::road)).orElse(null),
                from,
                to,
                text(record, "directionNamed")
                        .or(() -> text(record, "alertCDirectionNamed"))
                        .orElse(null),
                tpegName(record, "townName").map(Municipalities::name).orElse(null),
                firstText(record, "administrativeArea")
                        .or(() -> tpegName(record, "other"))
                        .orElse(null),
                text(record, "impactOnTraffic").orElse(null),
                geometry(record),
                junction.isPresent());
    }

    private static IncidentType classify(String recordType, Element record) {
        return switch (recordType) {
            case "Accident" -> ACCIDENT;
            case "VehicleObstruction" ->
                text(record, "vehicleObstructionType")
                                .filter("brokenDownVehicle"::equals)
                                .isPresent()
                        ? BREAKDOWN
                        : OBSTRUCTION;
            case "AnimalPresenceObstruction",
                    "GeneralObstruction",
                    "EnvironmentalObstruction",
                    "InfrastructureDamageObstruction" -> OBSTRUCTION;
            case "MaintenanceWorks", "ConstructionWorks" -> ROADWORKS;
            case "Activities" -> EVENT;
            case "WeatherRelatedRoadConditions", "PoorEnvironmentConditions" -> WEATHER;
            // Fuel, oil, mud or loose gravel on the road: a hazard on it, not the weather.
            case "NonWeatherRelatedRoadConditions" -> OBSTRUCTION;
            case "AbnormalTraffic" -> CONGESTION;
            case "RoadOrCarriagewayOrLaneManagement", "NetworkManagement" -> CLOSURE;
            default -> OTHER;
        };
    }

    /**
     * A point, or a line from the start to the end of a stretch. Coordinates come as
     * {@code <from>}/{@code <to>} for stretches and {@code <point>} for points; records that only
     * carry ALERT-C location codes have none.
     */
    private @Nullable Geometry geometry(Element record) {
        Coordinate from = null;
        Coordinate to = null;
        Coordinate point = null;
        for (Element coordinates : elements(record.getElementsByTagNameNS(DATEX_NS, "pointCoordinates"))
                .toList()) {
            Coordinate coordinate = coordinate(coordinates);
            if (coordinate == null) {
                continue;
            }
            switch (((Element) coordinates.getParentNode()).getLocalName()) {
                case "from" -> from = coordinate;
                case "to" -> to = coordinate;
                default -> point = point == null ? coordinate : point;
            }
        }
        if (from != null && to != null && !from.equals2D(to)) {
            return geometries.createLineString(new Coordinate[] {from, to});
        }
        Coordinate single = from != null ? from : to != null ? to : point;
        return single == null ? null : geometries.createPoint(single);
    }

    private static @Nullable Coordinate coordinate(Element pointCoordinates) {
        Optional<Double> latitude = text(pointCoordinates, "latitude").map(Double::parseDouble);
        Optional<Double> longitude = text(pointCoordinates, "longitude").map(Double::parseDouble);
        if (latitude.isEmpty() || longitude.isEmpty() || (latitude.get() == 0 && longitude.get() == 0)) {
            return null;
        }
        return new Coordinate(longitude.get(), latitude.get());
    }

    /** TPEG names carry their meaning in a sibling: {@code townName}, {@code linkName} (road), {@code other}. */
    private static Optional<String> tpegName(Element record, String descriptorType) {
        return elements(record.getElementsByTagNameNS(DATEX_NS, "name"))
                .filter(name -> text(name, "tpegDescriptorType")
                        .filter(descriptorType::equals)
                        .isPresent())
                .map(name -> text(name, "value"))
                .flatMap(Optional::stream)
                .findFirst();
    }

    private static Document read(byte[] xml) {
        try {
            DocumentBuilderFactory factory = DocumentBuilderFactory.newInstance();
            factory.setNamespaceAware(true);
            factory.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
            factory.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
            factory.setFeature("http://xml.org/sax/features/external-general-entities", false);
            factory.setFeature("http://xml.org/sax/features/external-parameter-entities", false);
            factory.setXIncludeAware(false);
            factory.setExpandEntityReferences(false);
            return factory.newDocumentBuilder().parse(new ByteArrayInputStream(xml));
        } catch (ParserConfigurationException | SAXException | IOException e) {
            throw new IllegalArgumentException("Unreadable DATEX publication: " + e.getMessage(), e);
        }
    }

    private static Stream<Element> elements(NodeList nodes) {
        return java.util.stream.IntStream.range(0, nodes.getLength()).mapToObj(i -> (Element) nodes.item(i));
    }

    /** Texts of every descendant with that local name, in document order, blanks left out. */
    private static Stream<String> texts(Element parent, String localName) {
        return elements(parent.getElementsByTagNameNS(DATEX_NS, localName))
                .map(Element::getTextContent)
                .map(String::strip)
                .filter(value -> !value.isEmpty());
    }

    private static Optional<String> text(Element parent, String localName) {
        return texts(parent, localName).findFirst();
    }

    /** Like {@link #text}, for wrappers such as {@code <administrativeArea><value>..</value>}. */
    private static Optional<String> firstText(Element parent, String localName) {
        return elements(parent.getElementsByTagNameNS(DATEX_NS, localName))
                .map(wrapper -> text(wrapper, "value"))
                .flatMap(Optional::stream)
                .findFirst();
    }

    private static Optional<Instant> instant(Optional<String> value) {
        return value.map(text -> OffsetDateTime.parse(text).toInstant());
    }

    /** {@code "_0:Accident"} → {@code "Accident"}. */
    private static String localName(String qualifiedName) {
        return qualifiedName.substring(qualifiedName.indexOf(':') + 1);
    }

    private static String decapitalize(String name) {
        return name.isEmpty() ? name : Character.toLowerCase(name.charAt(0)) + name.substring(1);
    }
}
