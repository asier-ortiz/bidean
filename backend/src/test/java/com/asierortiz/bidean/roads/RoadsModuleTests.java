package com.asierortiz.bidean.roads;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.argThat;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.BDDMockito.given;

import com.asierortiz.bidean.TestcontainersConfiguration;
import com.asierortiz.bidean.cameras.CamerasByRoad;
import com.asierortiz.bidean.cameras.RoadCameras;
import com.asierortiz.bidean.courses.RoadCourses;
import com.asierortiz.bidean.courses.RoadEnds;
import com.asierortiz.bidean.history.HistoryByRoad;
import com.asierortiz.bidean.history.KilometreIndex;
import com.asierortiz.bidean.history.KilometreLocation;
import com.asierortiz.bidean.history.NearestKilometre;
import com.asierortiz.bidean.history.RoadHistorySummary;
import com.asierortiz.bidean.incidents.IncidentsByRoad;
import com.asierortiz.bidean.incidents.RoadIncidents;
import com.asierortiz.bidean.shared.BoundingBox;
import com.asierortiz.bidean.shared.RoadCode;
import com.asierortiz.bidean.towns.Province;
import com.asierortiz.bidean.towns.Town;
import com.asierortiz.bidean.towns.TownAreas;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Envelope;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.LineString;
import org.locationtech.jts.geom.MultiLineString;
import org.locationtech.jts.geom.Point;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.geom.PrecisionModel;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

/** The catalogue on its own, with the incidents and cameras modules played by their public interfaces. */
@ApplicationModuleTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class RoadsModuleTests {

    @MockitoBean
    IncidentsByRoad incidents;

    @MockitoBean
    CamerasByRoad cameras;

    @MockitoBean
    HistoryByRoad history;

    @MockitoBean
    KilometreIndex kilometres;

    /** Knows no road's course unless a test says so. */
    @MockitoBean
    RoadCourses courses;

    /** Knows no town unless a test says so. */
    @MockitoBean
    TownAreas townAreas;

    @Autowired
    MockMvcTester mvc;

    @BeforeEach
    void someRoads() {
        given(incidents.summarize())
                .willReturn(List.of(
                        new RoadIncidents(RoadCode.valueOf("AP-68"), 2, 1, 13.0, 30.4, 3),
                        new RoadIncidents(RoadCode.valueOf("A-15"), 0, 0, 139.9, 159.0, 24),
                        new RoadIncidents(RoadCode.valueOf("GI-2132"), 1, 0, null, null, 1)));
        given(cameras.summarize())
                .willReturn(List.of(
                        new RoadCameras(RoadCode.valueOf("AP-68"), 20, 0.0, 74.0),
                        new RoadCameras(RoadCode.valueOf("A-8"), 87, 0.0, 139.0)));
        given(history.summarize())
                .willReturn(List.of(
                        new RoadHistorySummary(
                                RoadCode.valueOf("AP-68"),
                                1250,
                                0.0,
                                76.0,
                                List.of("Bilbao", "Orozko", "Zambrana"),
                                4.0,
                                70.0),
                        new RoadHistorySummary(RoadCode.valueOf("BI-3513"), 3, null, null, List.of(), null, null)));
    }

    @Test
    void listsEveryRoadWithIncidentsOrCamerasInNaturalOrder() {
        assertThat(mvc.get().uri("/api/v1/roads"))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$[*].code")
                .isEqualTo(List.of("A-8", "A-15", "AP-68", "BI-3513", "GI-2132"));
    }

    @Test
    void listsTheRoadsThatRunThroughATown() {
        var factory = new GeometryFactory(new PrecisionModel(), 4326);
        // A town a tenth of a degree square.
        var ground = factory.createMultiPolygon(new Polygon[] {
            factory.createPolygon(new Coordinate[] {
                new Coordinate(-2.9, 43.0),
                new Coordinate(-2.8, 43.0),
                new Coordinate(-2.8, 43.1),
                new Coordinate(-2.9, 43.1),
                new Coordinate(-2.9, 43.0)
            })
        });
        given(townAreas.find("orozko"))
                .willReturn(Optional.of(new Town("orozko", "Orozko", List.of(), Province.BIZKAIA)));
        given(townAreas.area("orozko")).willReturn(Optional.of(ground));
        // The AP-68 crosses it from side to side; the A-8 comes a hundred metres in at a corner and
        // leaves; the A-15 is elsewhere; the other two have no known course.
        given(courses.course(RoadCode.valueOf("AP-68")))
                .willReturn(Optional.of(course(factory, -2.95, 43.05, -2.75, 43.05)));
        given(courses.course(RoadCode.valueOf("A-8")))
                .willReturn(Optional.of(course(factory, -2.801, 42.99, -2.801, 43.001)));
        given(courses.course(RoadCode.valueOf("A-15")))
                .willReturn(Optional.of(course(factory, -1.95, 43.2, -1.9, 43.3)));

        assertThat(mvc.get().uri("/api/v1/roads?town=orozko"))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat().extractingPath("$[*].code").isEqualTo(List.of("AP-68"));
                    // As the catalogue has it: with what is on it now.
                    json.assertThat().extractingPath("$[0].activeIncidents").isEqualTo(2);
                });
    }

    @Test
    void listsTheRoadsThatRunThroughAProvince() {
        var factory = new GeometryFactory(new PrecisionModel(), 4326);
        // A province as a square of a tenth of a degree.
        var ground = factory.createMultiPolygon(new Polygon[] {
            factory.createPolygon(new Coordinate[] {
                new Coordinate(-2.9, 43.0),
                new Coordinate(-2.8, 43.0),
                new Coordinate(-2.8, 43.1),
                new Coordinate(-2.9, 43.1),
                new Coordinate(-2.9, 43.0)
            })
        });
        given(townAreas.area(Province.BIZKAIA)).willReturn(Optional.of(ground));
        // The AP-68 lies whole within it; the A-8 crosses it and goes on; the A-15 clips a corner by a
        // hundred metres; the other two have no known course.
        given(courses.course(RoadCode.valueOf("AP-68")))
                .willReturn(Optional.of(course(factory, -2.88, 43.05, -2.82, 43.05)));
        given(courses.course(RoadCode.valueOf("A-8")))
                .willReturn(Optional.of(course(factory, -2.95, 43.02, -2.75, 43.02)));
        given(courses.course(RoadCode.valueOf("A-15")))
                .willReturn(Optional.of(course(factory, -2.801, 42.99, -2.801, 43.001)));

        assertThat(mvc.get().uri("/api/v1/roads?province=bizkaia"))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$[*].code")
                .isEqualTo(List.of("A-8", "AP-68"));
        assertThat(mvc.get().uri("/api/v1/roads?province=navarra"))
                .hasStatus(HttpStatus.NOT_FOUND)
                .bodyJson()
                .extractingPath("$.title")
                .isEqualTo("Province not found");
    }

    @Test
    void answersTheRoadsOfAnUnknownTownWithProblemDetails() {
        assertThat(mvc.get().uri("/api/v1/roads?town=atlantis"))
                .hasStatus(HttpStatus.NOT_FOUND)
                .bodyJson()
                .extractingPath("$.title")
                .isEqualTo("Town not found");
    }

    private static MultiLineString course(GeometryFactory factory, double... lonLat) {
        Coordinate[] points = new Coordinate[lonLat.length / 2];
        for (int i = 0; i < points.length; i++) {
            points[i] = new Coordinate(lonLat[2 * i], lonLat[2 * i + 1]);
        }
        return factory.createMultiLineString(new LineString[] {factory.createLineString(points)});
    }

    @Test
    void mergesWhatIncidentsAndCamerasKnowAboutARoad() {
        assertThat(mvc.get().uri("/api/v1/roads/ap68")).hasStatusOk().bodyJson().isEqualTo("""
                        {"code": "AP-68", "slug": "ap-68", "kmFrom": 0.0, "kmTo": 76.0,
                         "activeIncidents": 2, "upcomingIncidents": 1, "cameras": 20, "pastIncidents": 1250,
                         "inHistory": true, "towns": ["Bilbao", "Orozko", "Zambrana"], "bounds": null, "trace": null,
                         "traceSource": null, "otherNames": [], "townSlugs": {}}
                        """);
    }

    @Test
    void saysWhichOfARoadsTownsHaveAPageOfTheirOwn() {
        // The history's Bilbao and Zambrana are municipalities; no town goes by "Orozko" here, as none
        // would by a village at the end of a lane.
        given(townAreas.named("Bilbao"))
                .willReturn(Optional.of(new Town("bilbao", "Bilbao", List.of(), Province.BIZKAIA)));
        given(townAreas.named("Zambrana"))
                .willReturn(Optional.of(new Town("zambrana", "Zambrana", List.of(), Province.ARABA)));

        assertThat(mvc.get().uri("/api/v1/roads/ap-68"))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$.townSlugs")
                .isEqualTo(Map.of("Bilbao", "bilbao", "Zambrana", "zambrana"));
    }

    @Test
    void callsARoadsTownsWhatTheirOwnPagesCallThem() {
        // The history writes Orozko as the feeds do. Its Zambrana stands here for a second spelling of
        // Bilbao: one town, listed once.
        given(townAreas.named("Orozko"))
                .willReturn(Optional.of(new Town("orozko", "Orozko/Orozco", List.of(), Province.BIZKAIA)));
        given(townAreas.named("Orozko/Orozco"))
                .willReturn(Optional.of(new Town("orozko", "Orozko/Orozco", List.of(), Province.BIZKAIA)));
        given(townAreas.named("Zambrana"))
                .willReturn(Optional.of(new Town("bilbao", "Bilbao", List.of(), Province.BIZKAIA)));
        given(townAreas.named("Bilbao"))
                .willReturn(Optional.of(new Town("bilbao", "Bilbao", List.of(), Province.BIZKAIA)));

        assertThat(mvc.get().uri("/api/v1/roads/ap-68"))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat().extractingPath("$.towns").isEqualTo(List.of("Bilbao", "Orozko/Orozco"));
                    json.assertThat()
                            .extractingPath("$.townSlugs")
                            .isEqualTo(Map.of("Bilbao", "bilbao", "Orozko/Orozco", "orozko"));
                });
    }

    @Test
    void namesARoadAfterThePlacesAtTheEndsOfItsCourseWhenTheHistoryDoesNot() {
        var factory = new GeometryFactory(new PrecisionModel(), 4326);
        var nearAstigarraga = factory.createPoint(new Coordinate(-1.95, 43.28));
        var nearBerastegi = factory.createPoint(new Coordinate(-2.03, 43.11));
        given(courses.ends(RoadCode.valueOf("A-15")))
                .willReturn(Optional.of(new RoadEnds(
                        new RoadEnds.End(nearAstigarraga, "Astigarraga"),
                        new RoadEnds.End(nearBerastegi, "Berastegi"))));
        // Its lowest kilometre point lies at Berastegi's end.
        given(kilometres.points())
                .willReturn(List.of(
                        new KilometreLocation(RoadCode.valueOf("A-15"), 140, -2.02, 43.12),
                        new KilometreLocation(RoadCode.valueOf("A-15"), 165, -1.96, 43.27)));

        assertThat(mvc.get().uri("/api/v1/roads"))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$[1].towns")
                .isEqualTo(List.of("Berastegi", "Astigarraga"));
    }

    @Test
    void tellsARoadsKilometresByItsKilometrePointsToo() {
        // The A-15 here has incidents between kilometres 139.9 and 159, and neither cameras nor a
        // history: its kilometre points go on ten kilometres more. So the A-636 was told as a road of
        // three kilometres, 1 to 4, where the incidents of the day were.
        given(kilometres.points())
                .willReturn(List.of(
                        new KilometreLocation(RoadCode.valueOf("A-15"), 138, -2.02, 43.12),
                        new KilometreLocation(RoadCode.valueOf("A-15"), 150, -1.99, 43.20),
                        new KilometreLocation(RoadCode.valueOf("A-15"), 169, -1.96, 43.29)));

        var roads = assertThat(mvc.get().uri("/api/v1/roads")).hasStatusOk().bodyJson();
        roads.extractingPath("$[1].code").isEqualTo("A-15");
        roads.extractingPath("$[1].kmFrom").isEqualTo(138.0);
        roads.extractingPath("$[1].kmTo").isEqualTo(169.0);
        // A road whose points say no more than what was seen on it stays as it was.
        roads.extractingPath("$[2].kmFrom").isEqualTo(0.0);
        roads.extractingPath("$[2].kmTo").isEqualTo(76.0);
    }

    @Test
    void namesTheEndTheHistorysTownsFallWellShortOfAfterThePlaceThere() {
        // The history's towns lie between kilometres 4 and 30, and the road goes on to kilometre 80
        // (the A-1 of Álava: named up to Vitoria-Gasteiz, and going on to Egino).
        given(history.summarize())
                .willReturn(List.of(new RoadHistorySummary(
                        RoadCode.valueOf("AP-68"), 420, 0.0, 80.0, List.of("Bilbao", "Orozko"), 4.0, 30.0)));
        given(kilometres.points())
                .willReturn(List.of(
                        new KilometreLocation(RoadCode.valueOf("AP-68"), 0, -2.92, 43.25),
                        new KilometreLocation(RoadCode.valueOf("AP-68"), 80, -2.95, 42.68)));
        given(courses.placeAt(argThat(point -> point != null && point.getY() < 43)))
                .willReturn(Optional.of("Zambrana"));

        assertThat(mvc.get().uri("/api/v1/roads"))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$[2].towns")
                .isEqualTo(List.of("Bilbao", "Orozko", "Zambrana"));
    }

    @Test
    void tellsAPlaceFromATownUnderAnotherSpelling() {
        assertThat(RoadCatalog.isNew("Moreda de Álava/Moreda Araba", List.of("Moreda de Alava", "Oyón-Oion")))
                .isFalse();
        assertThat(RoadCatalog.isNew("Oion", List.of("Moreda de Alava", "Oyón-Oion")))
                .isFalse();
        assertThat(RoadCatalog.isNew("Egino", List.of("Armiñón", "Vitoria-Gasteiz")))
                .isTrue();
    }

    @Test
    void tellsTheRoadsTheHistoryLeavesOut() {
        // Since the live feed has been watched it has published 24 incidents on the A-15 and the
        // history none of those days; three on the AP-68, and the history two.
        Instant since = Instant.parse("2026-12-13T00:25:00Z");
        given(incidents.watchingSince()).willReturn(Optional.of(since));
        given(history.startedSince(since)).willReturn(Map.of(RoadCode.valueOf("AP-68"), 2L));

        assertThat(mvc.get().uri("/api/v1/roads")).hasStatusOk().bodyJson().satisfies(json -> {
            json.assertThat().extractingPath("$[1].code").isEqualTo("A-15");
            json.assertThat().extractingPath("$[1].inHistory").isEqualTo(false);
            json.assertThat().extractingPath("$[2].inHistory").isEqualTo(true);
            // One incident says nothing either way.
            json.assertThat().extractingPath("$[4].code").isEqualTo("GI-2132");
            json.assertThat().extractingPath("$[4].inHistory").isEqualTo(true);
        });
    }

    @Test
    void namesTheTownsAlongEachRoadWhereTheHistoryKnowsThem() {
        assertThat(mvc.get().uri("/api/v1/roads")).hasStatusOk().bodyJson().satisfies(json -> {
            json.assertThat().extractingPath("$[2].towns").isEqualTo(List.of("Bilbao", "Orozko", "Zambrana"));
            // The A-8 only has cameras.
            json.assertThat().extractingPath("$[0].towns").isEqualTo(List.of());
        });
    }

    @Test
    void framesARoadAroundItsKilometrePointsAndCameras() {
        given(kilometres.extent(RoadCode.valueOf("AP-68")))
                .willReturn(Optional.of(new Envelope(-3.0, -2.7, 42.9, 43.2)));
        given(cameras.extent(RoadCode.valueOf("AP-68"))).willReturn(Optional.of(new Envelope(-2.6, -2.6, 42.8, 42.8)));

        // The margin keeps a single camera, or a straight road, from being a line on the map.
        assertThat(mvc.get().uri("/api/v1/roads/AP-68"))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$.bounds")
                .convertTo(BoundingBox.class)
                .satisfies(bounds -> {
                    assertThat(bounds.minLon()).isCloseTo(-3.005, within(1e-9));
                    assertThat(bounds.minLat()).isCloseTo(42.795, within(1e-9));
                    assertThat(bounds.maxLon()).isCloseTo(-2.595, within(1e-9));
                    assertThat(bounds.maxLat()).isCloseTo(43.205, within(1e-9));
                });
    }

    @Test
    void drawsARoadThroughItsKilometrePoints() {
        var factory = new GeometryFactory(new PrecisionModel(), 4326);
        given(kilometres.outline(RoadCode.valueOf("AP-68")))
                .willReturn(Optional.of(factory.createMultiLineString(new LineString[] {
                    factory.createLineString(
                            new Coordinate[] {new Coordinate(-2.9, 43.0), new Coordinate(-2.89, 43.01)})
                })));

        assertThat(mvc.get().uri("/api/v1/roads/AP-68"))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat().extractingPath("$.trace.type").isEqualTo("MultiLineString");
                    json.assertThat()
                            .extractingPath("$.trace.coordinates")
                            .isEqualTo(List.of(List.of(List.of(-2.9, 43.0), List.of(-2.89, 43.01))));
                    json.assertThat().extractingPath("$.traceSource").isEqualTo("KILOMETRE_POINTS");
                });
    }

    @Test
    void drawsARoadAlongItsCourseWhenOpenStreetMapHasIt() {
        var factory = new GeometryFactory(new PrecisionModel(), 4326);
        LineString[] carriageways = {
            factory.createLineString(new Coordinate[] {new Coordinate(-2.9, 43.0), new Coordinate(-2.85, 43.05)}),
            factory.createLineString(new Coordinate[] {new Coordinate(-2.9, 42.999), new Coordinate(-2.85, 43.049)})
        };
        given(courses.course(RoadCode.valueOf("AP-68")))
                .willReturn(Optional.of(factory.createMultiLineString(carriageways)));
        given(kilometres.outline(RoadCode.valueOf("AP-68")))
                .willReturn(Optional.of(factory.createMultiLineString(new LineString[] {
                    factory.createLineString(
                            new Coordinate[] {new Coordinate(-2.9, 43.0), new Coordinate(-2.89, 43.01)})
                })));

        assertThat(mvc.get().uri("/api/v1/roads/AP-68"))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat().extractingPath("$.traceSource").isEqualTo("OPENSTREETMAP");
                    json.assertThat()
                            .extractingPath("$.trace.coordinates.length()")
                            .isEqualTo(2);
                    // Framed around the whole course.
                    json.assertThat().extractingPath("$.bounds.maxLat").isEqualTo(43.055);
                });
    }

    @Test
    void drawsSeveralRoadsAtOnceEachWithALighterLine() {
        var factory = new GeometryFactory(new PrecisionModel(), 4326);
        // A course with a vertex two metres off the straight line between its neighbours, and one a
        // hundred metres off: the first goes, the second stays.
        given(courses.course(RoadCode.valueOf("AP-68")))
                .willReturn(Optional.of(factory.createMultiLineString(new LineString[] {
                    factory.createLineString(new Coordinate[] {
                        new Coordinate(-2.9, 43.0),
                        new Coordinate(-2.895, 43.00002),
                        new Coordinate(-2.89, 43.0),
                        new Coordinate(-2.885, 43.001),
                        new Coordinate(-2.88, 43.0)
                    })
                })));
        // No course from OpenStreetMap: the line through its kilometre points, as its page draws it.
        given(kilometres.outline(RoadCode.valueOf("A-8")))
                .willReturn(Optional.of(factory.createMultiLineString(new LineString[] {
                    factory.createLineString(new Coordinate[] {new Coordinate(-2.9, 43.3), new Coordinate(-2.8, 43.4)})
                })));

        // In the order asked, each once; a road the catalogue does not hold (N-240) is left out, and
        // so is one that nothing places (A-15).
        assertThat(mvc.get().uri("/api/v1/roads/traces?roads=a8,AP-68,N-240,ap68,A-15"))
                .hasStatusOk()
                .hasHeader("Cache-Control", "max-age=3600, public")
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat().extractingPath("$[*].code").isEqualTo(List.of("A-8", "AP-68"));
                    json.assertThat().extractingPath("$[0].trace.type").isEqualTo("MultiLineString");
                    json.assertThat()
                            .extractingPath("$[1].trace.coordinates")
                            .isEqualTo(List.of(List.of(
                                    List.of(-2.9, 43.0),
                                    List.of(-2.89, 43.0),
                                    List.of(-2.885, 43.001),
                                    List.of(-2.88, 43.0))));
                });
    }

    @Test
    void drawsOfARoadTheStretchAskedForAlongItsCourse() {
        var factory = new GeometryFactory(new PrecisionModel(), 4326);
        RoadCode road = RoadCode.valueOf("AP-68");
        // Two carriageways with a bend, and a kilometre every hundredth of a degree east of -3.
        given(courses.course(road)).willReturn(Optional.of(factory.createMultiLineString(new LineString[] {
            factory.createLineString(new Coordinate[] {
                new Coordinate(-3.0, 43.0), new Coordinate(-2.85, 43.02), new Coordinate(-2.7, 43.0)
            }),
            factory.createLineString(new Coordinate[] {
                new Coordinate(-3.0, 42.999), new Coordinate(-2.85, 43.019), new Coordinate(-2.7, 42.999)
            })
        })));
        given(kilometres.kilometreAt(eq(road), any(Point.class))).willAnswer(asked -> {
            Point at = asked.getArgument(1);
            return Optional.of(new NearestKilometre((at.getX() + 3) * 100, 20));
        });
        given(kilometres.outline(RoadCode.valueOf("A-8")))
                .willReturn(Optional.of(factory.createMultiLineString(new LineString[] {
                    factory.createLineString(new Coordinate[] {new Coordinate(-2.9, 43.3), new Coordinate(-2.8, 43.4)})
                })));

        // The kilometres in either order; a road asked for whole beside it is drawn whole.
        assertThat(mvc.get().uri("/api/v1/roads/traces?roads=ap68:20-10.0,A-8"))
                .hasStatusOk()
                .hasHeader("Cache-Control", "max-age=3600, public")
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat().extractingPath("$[*].code").isEqualTo(List.of("AP-68", "A-8"));
                    json.assertThat().extractingPath("$[1].from").isNull();
                    json.assertThat().extractingPath("$[1].to").isNull();
                    json.assertThat().extractingPath("$[0].from").isEqualTo(10.0);
                    json.assertThat().extractingPath("$[0].to").isEqualTo(20.0);
                    // Both carriageways, each cut at the two kilometres.
                    json.assertThat()
                            .extractingPath("$[0].trace.coordinates")
                            .isEqualTo(List.of(
                                    List.of(List.of(-2.9, 43.013333), List.of(-2.85, 43.02), List.of(-2.8, 43.013333)),
                                    List.of(
                                            List.of(-2.9, 43.012333),
                                            List.of(-2.85, 43.019),
                                            List.of(-2.8, 43.012333))));
                });
    }

    @Test
    void drawsTheWholeRoadWhenNothingPlacesTheStretchAlongIt() {
        var factory = new GeometryFactory(new PrecisionModel(), 4326);
        RoadCode road = RoadCode.valueOf("AP-68");
        given(courses.course(road)).willReturn(Optional.of(factory.createMultiLineString(new LineString[] {
            factory.createLineString(new Coordinate[] {new Coordinate(-3.0, 42.9), new Coordinate(-2.7, 43.2)})
        })));
        // No kilometre point of the road is known: nothing tells one part of its course from another.

        assertThat(mvc.get().uri("/api/v1/roads/traces?roads=AP-68:10-30,AP-68:10-10.05"))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    // Two kilometre points fifty metres apart are no stretch either.
                    json.assertThat().extractingPath("$[*].code").isEqualTo(List.of("AP-68", "AP-68"));
                    for (int asked = 0; asked < 2; asked++) {
                        json.assertThat()
                                .extractingPath("$[" + asked + "].from")
                                .isNull();
                        json.assertThat().extractingPath("$[" + asked + "].to").isNull();
                        json.assertThat()
                                .extractingPath("$[" + asked + "].trace.coordinates")
                                .isEqualTo(List.of(List.of(List.of(-3.0, 42.9), List.of(-2.7, 43.2))));
                    }
                });
    }

    @Test
    void stopsAStretchWhereTheRoadsKilometrePointsEnd() {
        var factory = new GeometryFactory(new PrecisionModel(), 4326);
        RoadCode road = RoadCode.valueOf("AP-68");
        // The course goes on east of the last kilometre point, the 20th at -2.8.
        given(courses.course(road)).willReturn(Optional.of(factory.createMultiLineString(new LineString[] {
            factory.createLineString(new Coordinate[] {
                new Coordinate(-3.0, 43.0), new Coordinate(-2.8, 43.01), new Coordinate(-2.7, 43.0)
            })
        })));
        given(kilometres.points())
                .willReturn(List.of(
                        new KilometreLocation(road, 0, -3.0, 43.0), new KilometreLocation(road, 20, -2.8, 43.01)));
        given(kilometres.kilometreAt(eq(road), any(Point.class))).willAnswer(asked -> {
            Point at = asked.getArgument(1);
            double km = Math.min(20, (at.getX() + 3) * 100);
            // Past the last point every place is nearest to it, and further from it the further east.
            return Optional.of(new NearestKilometre(km, Math.max(0, at.getX() + 2.8) * 81_000));
        });

        assertThat(mvc.get().uri("/api/v1/roads/traces?roads=AP-68:10-20"))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$[0].trace.coordinates")
                .isEqualTo(List.of(List.of(List.of(-2.9, 43.005), List.of(-2.8, 43.01))));
    }

    @Test
    void drawsAStretchThroughItsKilometrePointsWhenTheRoadHasNoCourse() {
        var factory = new GeometryFactory(new PrecisionModel(), 4326);
        RoadCode road = RoadCode.valueOf("A-8");
        given(kilometres.trace(road, 100.5, 103.0)).willReturn(Optional.of(factory.createLineString(new Coordinate[] {
            new Coordinate(-2.9, 43.3), new Coordinate(-2.88, 43.32), new Coordinate(-2.85, 43.3)
        })));

        assertThat(mvc.get().uri("/api/v1/roads/traces?roads=A-8:100.5-103"))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat().extractingPath("$[0].from").isEqualTo(100.5);
                    json.assertThat().extractingPath("$[0].to").isEqualTo(103.0);
                    json.assertThat()
                            .extractingPath("$[0].trace.coordinates")
                            .isEqualTo(
                                    List.of(List.of(List.of(-2.9, 43.3), List.of(-2.88, 43.32), List.of(-2.85, 43.3))));
                });
    }

    @Test
    void refusesAStretchThatIsNotTwoKilometrePoints() {
        for (String stretch : List.of("AP-68:10", "AP-68:10-", "AP-68:-10", "AP-68:a-b", "AP-68:10-20-30", ":10-20")) {
            assertThat(mvc.get().uri("/api/v1/roads/traces?roads=" + stretch))
                    .as(stretch)
                    .hasStatus(HttpStatus.BAD_REQUEST);
        }
        // Nor does any road reach such a kilometre.
        assertThat(mvc.get().uri("/api/v1/roads/traces?roads=AP-68:10-2000")).hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void refusesToDrawMoreRoadsThanAVisitorMayFollow() {
        String tooMany = java.util.stream.IntStream.rangeClosed(1, RoadController.MAX_TRACES + 1)
                .mapToObj(number -> "BI-" + number)
                .collect(java.util.stream.Collectors.joining(","));

        assertThat(mvc.get().uri("/api/v1/roads/traces?roads=" + tooMany))
                .hasStatus(HttpStatus.BAD_REQUEST)
                .bodyJson()
                .extractingPath("$.title")
                .isEqualTo("Too many roads");
        // And what is not a road code is refused as on a road's own address.
        assertThat(mvc.get().uri("/api/v1/roads/traces?roads=AP-68,not-a-road")).hasStatus(HttpStatus.BAD_REQUEST);
    }

    @Test
    void listsTheKilometrePointsOfEveryRoadForTheBrowserToFindWhatIsNear() {
        given(kilometres.points())
                .willReturn(List.of(
                        new KilometreLocation(RoadCode.valueOf("A-8"), 100, -2.123456789, 43.31),
                        new KilometreLocation(RoadCode.valueOf("AP-68"), 3, -2.9, 43.2),
                        new KilometreLocation(RoadCode.valueOf("AP-68"), 4, -2.89, 43.19)));

        var response =
                assertThat(mvc.get().uri("/api/v1/roads/kilometre-points")).hasStatusOk();
        response.headers().hasValue("Cache-Control", "max-age=3600, public");
        response.bodyJson().isEqualTo("""
                [{"road": "A-8", "points": [{"km": 100, "lon": -2.12346, "lat": 43.31}]},
                 {"road": "AP-68", "points": [{"km": 3, "lon": -2.9, "lat": 43.2},
                                              {"km": 4, "lon": -2.89, "lat": 43.19}]}]
                """);
    }

    @Test
    void leavesTheFrameOutWhenNothingOnTheRoadHasAPosition() {
        assertThat(mvc.get().uri("/api/v1/roads/GI-2132"))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$.bounds")
                .isNull();
    }

    @Test
    void leavesTheFrameOutOfTheCatalogue() {
        assertThat(mvc.get().uri("/api/v1/roads"))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$[0]")
                .asMap()
                .doesNotContainKey("bounds");
    }

    @Test
    void leavesTheStretchOpenWhenNothingOnTheRoadHasAKilometre() {
        assertThat(mvc.get().uri("/api/v1/roads/GI-2132"))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat().extractingPath("$.kmFrom").isNull();
                    json.assertThat().extractingPath("$.cameras").isEqualTo(0);
                });
    }

    @Test
    void answersNotFoundForARoadNothingHasBeenSeenOn() {
        assertThat(mvc.get().uri("/api/v1/roads/N-240"))
                .hasStatus(HttpStatus.NOT_FOUND)
                .bodyJson()
                .extractingPath("$.title")
                .isEqualTo("Road not found");
    }

    @Test
    void rejectsWhatIsNotARoadCode() {
        assertThat(mvc.get().uri("/api/v1/roads/not-a-road")).hasStatus(HttpStatus.BAD_REQUEST);
    }
}
