package com.asierortiz.bidean.feeds.datex;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

import com.asierortiz.bidean.feeds.DatexSituation;
import com.asierortiz.bidean.feeds.DatexSnapshot;
import com.asierortiz.bidean.shared.IncidentType;
import com.asierortiz.bidean.shared.KilometrePoint;
import com.asierortiz.bidean.shared.RoadCode;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.Point;
import org.springframework.core.io.ClassPathResource;

/** Against a real publication recorded on 13 Dec 2026, cut down to one situation of each kind. */
class DatexParserTests {

    static DatexSnapshot snapshot;
    static Map<String, DatexSituation> byId;

    @BeforeAll
    static void parseFixture() throws IOException {
        byte[] xml = new ClassPathResource("fixtures/datex/situation-publication.xml").getContentAsByteArray();
        snapshot = new DatexParser().parse(xml);
        byId = snapshot.situations().stream().collect(Collectors.toMap(DatexSituation::id, Function.identity()));
    }

    @Test
    void readsThePublicationTimeAndEverySituation() {
        assertThat(snapshot.publishedAt()).isEqualTo(Instant.parse("2026-12-12T23:48:38.633Z"));
        assertThat(byId).hasSize(7);
    }

    @Test
    void readsAnAccidentAtAKilometrePoint() {
        DatexSituation accident = byId.get("GUID_823563");

        assertThat(accident.type()).isEqualTo(IncidentType.ACCIDENT);
        assertThat(accident.detail()).isEqualTo("accident");
        assertThat(accident.version()).isEqualTo(1);
        assertThat(accident.createdAt()).isEqualTo(Instant.parse("2026-12-12T22:46:31Z"));
        assertThat(accident.validFrom()).isEqualTo(accident.createdAt());
        assertThat(accident.validUntil()).isNull();
        assertThat(accident.road()).isEqualTo(RoadCode.valueOf("AP-68"));
        assertThat(accident.from()).isEqualTo(new KilometrePoint(30));
        assertThat(accident.to()).isNull();
        assertThat(accident.direction()).isEqualTo("BILBAO");
        assertThat(accident.municipality()).isEqualTo("Zuia");
        assertThat(accident.province()).isEqualTo("ARABA");
        assertThat(accident.trafficImpact()).isEqualTo("freeFlow");
        assertThat(accident.geometry()).isInstanceOf(Point.class);
        Point point = (Point) accident.geometry();
        assertThat(point.getX()).isEqualTo(-2.8997);
        assertThat(point.getY()).isEqualTo(43.0085);
        assertThat(point.getSRID()).isEqualTo(4326);
    }

    @Test
    void tellsABrokenDownVehicleFromOtherObstructions() {
        assertThat(byId.get("GUID_823564").type()).isEqualTo(IncidentType.BREAKDOWN);
        assertThat(byId.get("GUID_823564").detail()).isEqualTo("brokenDownVehicle");
    }

    @Test
    void readsAStretchAsALineFromStartToEnd() {
        DatexSituation works = byId.get("GUID_811563");

        assertThat(works.type()).isEqualTo(IncidentType.ROADWORKS);
        assertThat(works.version()).isEqualTo(115);
        assertThat(works.from()).isEqualTo(new KilometrePoint(19));
        assertThat(works.to()).isEqualTo(new KilometrePoint(22));
        assertThat(works.direction()).isEqualTo("ZARAGOZA");
        assertThat(works.trafficImpact()).isEqualTo("freeFlow");
        assertThat(works.geometry()).isInstanceOf(LineString.class);
        LineString line = (LineString) works.geometry();
        assertThat(line.getStartPoint().getY()).isEqualTo(43.0952); // <from>, listed after <to>
        assertThat(line.getEndPoint().getY()).isEqualTo(43.0709);
    }

    @Test
    void keepsSituationsThatOnlyHaveAlertCCodesWithoutGeometry() {
        DatexSituation works = byId.get("GUID_765276");

        assertThat(works.geometry()).isNull();
        assertThat(works.road()).isEqualTo(RoadCode.valueOf("GI-631"));
        assertThat(works.from()).isEqualTo(new KilometrePoint(23));
        assertThat(works.to()).isEqualTo(new KilometrePoint(24));
        assertThat(works.trafficImpact()).isEqualTo("congested");
    }

    @Test
    void readsThePlannedEndOfWorksAndEvents() {
        assertThat(byId.get("GUID_257013").validUntil()).isEqualTo(Instant.parse("2026-12-22T23:00:00Z"));

        DatexSituation event = byId.get("GUID_265440");
        assertThat(event.type()).isEqualTo(IncidentType.EVENT);
        assertThat(event.road()).isEqualTo(RoadCode.valueOf("BI-3602"));
        assertThat(event.trafficImpact()).isEqualTo("impossible");
    }

    @Test
    void readsTheSlipRoadsOfAJunctionAsTheirRoadAtTheJunctionsKilometre() throws IOException {
        // Recorded on 18 Dec 2026: four of the eight roadworks the feed filed under a junction's name.
        byte[] xml = new ClassPathResource("fixtures/datex/junctions.xml").getContentAsByteArray();
        Map<String, DatexSituation> junctions = new DatexParser()
                .parse(xml).situations().stream().collect(Collectors.toMap(DatexSituation::id, Function.identity()));

        // GI-20-10-3-1, from 0 to 180 m along the slip road: the junction of km 10.
        DatexSituation slipRoad = junctions.get("GUID_265684");
        assertThat(slipRoad.road()).isEqualTo(RoadCode.valueOf("GI-20"));
        assertThat(slipRoad.from()).isEqualTo(new KilometrePoint(10));
        assertThat(slipRoad.to()).isNull();
        assertThat(slipRoad.junction()).isTrue();
        assertThat(slipRoad.direction()).isEqualTo("AÑORGA");
        // N-634-63, which gives the junction's own kilometre as its distance.
        assertThat(junctions.get("GUID_266097"))
                .extracting(DatexSituation::road, DatexSituation::from, DatexSituation::to, DatexSituation::junction)
                .containsExactly(RoadCode.valueOf("N-634"), new KilometrePoint(63), null, true);
        // RAMAL AP8 121 E and GI-20-7-Enlace Loiola,
        assertThat(junctions.get("GUID_264945"))
                .extracting(DatexSituation::road, DatexSituation::from, DatexSituation::junction)
                .containsExactly(RoadCode.valueOf("AP-8"), new KilometrePoint(121), true);
        assertThat(junctions.get("GUID_266235"))
                .extracting(DatexSituation::road, DatexSituation::from, DatexSituation::junction)
                .containsExactly(RoadCode.valueOf("GI-20"), new KilometrePoint(7), true);
        // What is on a road itself is not on a junction.
        assertThat(byId.values()).noneMatch(DatexSituation::junction);
    }

    @Test
    void filesFuelOnTheRoadAsAnObstructionNotAsTheWeather() throws IOException {
        // Recorded on 17 Dec 2026: petrol on the GI-20 at Donostia, with long delays.
        byte[] xml = new ClassPathResource("fixtures/datex/road-conditions.xml").getContentAsByteArray();

        DatexSituation petrol = new DatexParser().parse(xml).situations().getFirst();

        assertThat(petrol.type()).isEqualTo(IncidentType.OBSTRUCTION);
        assertThat(petrol.detail()).isEqualTo("petrolOnRoadway");
    }

    @Test
    void refusesDocumentTypeDeclarations() {
        String xxe = """
                <?xml version="1.0"?>
                <!DOCTYPE d [<!ENTITY secret SYSTEM "file:///etc/passwd">]>
                <d2LogicalModel xmlns="http://datex2.eu/schema/1_0/1_0">&secret;</d2LogicalModel>
                """;

        assertThatIllegalArgumentException()
                .isThrownBy(() -> new DatexParser().parse(xxe.getBytes(StandardCharsets.UTF_8)));
    }
}
