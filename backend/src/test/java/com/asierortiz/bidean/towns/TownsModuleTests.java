package com.asierortiz.bidean.towns;

import static com.asierortiz.bidean.towns.TownIndexTests.WGS84;
import static com.asierortiz.bidean.towns.TownIndexTests.square;
import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.clearInvocations;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;

import com.asierortiz.bidean.TestcontainersConfiguration;
import com.asierortiz.bidean.feeds.FeedTown;
import com.asierortiz.bidean.feeds.FeedUnavailableException;
import com.asierortiz.bidean.feeds.OpenStreetMapImports;
import com.asierortiz.bidean.feeds.OpenStreetMapImports.Dataset;
import com.asierortiz.bidean.feeds.TownFeed;
import java.util.List;
import java.util.stream.IntStream;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.Coordinate;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

/** The import from a mocked OpenStreetMap feed into PostGIS, and the towns served from it. */
@ApplicationModuleTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@TestPropertySource(properties = "bidean.towns.import-on-startup=false")
class TownsModuleTests {

    static final FeedTown BILBAO = new FeedTown("48020", "Bilbao", List.of(), 350_975, square(-3.0, 43.2, 0.1));
    static final FeedTown DONOSTIA = new FeedTown(
            "20069", "Donostia/San Sebastián", List.of("San Sebastián", "Donostia"), 189_507, square(-2.0, 43.2, 0.1));
    static final FeedTown LEGUTIO = new FeedTown(
            "01058", "Legutio", List.of("Villarreal de Álava", "Legutiano"), 1_900, square(-2.7, 42.9, 0.1));

    @MockitoBean
    TownFeed feed;

    /** Where the import says how it went. */
    @MockitoBean
    OpenStreetMapImports outcomes;

    @Autowired
    TownImport imports;

    @Autowired
    TownAreas towns;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    MockMvcTester mvc;

    @BeforeEach
    void startWithThreeTowns() {
        jdbc.sql("DELETE FROM town").update();
        given(feed.towns()).willReturn(List.of(BILBAO, DONOSTIA, LEGUTIO));
        imports.loadAndImportIfNone();
        assertThat(imports.importNow()).isEqualTo(3);
        verify(outcomes).succeeded(Dataset.TOWNS);
        clearInvocations(outcomes);
    }

    @Test
    void keepsEachTownsGroundAndFindsItBySlugNameAndPlace() {
        assertThat(towns.all()).extracting(Town::name).containsExactly("Bilbao", "Donostia/San Sebastián", "Legutio");
        assertThat(towns.find("donostia")).map(Town::slug).contains("donostia-san-sebastian");
        assertThat(towns.named("Legutiano")).map(Town::province).contains(Province.ARABA);
        assertThat(towns.crossedBy(WGS84.createPoint(new Coordinate(-2.95, 43.25))))
                .extracting(Town::slug)
                .containsExactly("bilbao");
        assertThat(towns.area("bilbao")).hasValueSatisfying(area -> {
            assertThat(area.getSRID()).isEqualTo(4326);
            assertThat(area.getArea()).isEqualTo(square(-3.0, 43.2, 0.1).getArea());
        });
        // A town's ground is asked for by its own slug, not by a shorter one.
        assertThat(towns.area("donostia")).isEmpty();
    }

    @Test
    void servesFromTheDatabaseAfterARestart() {
        given(feed.towns()).willThrow(new FeedUnavailableException("OpenStreetMap is down", null));

        imports.loadAndImportIfNone();

        assertThat(towns.all()).hasSize(3);
    }

    @Test
    void keepsTheTownsThereWereWhenOpenStreetMapAnswersWithAFewOrNone() {
        given(feed.towns()).willReturn(List.of(BILBAO));
        assertThat(imports.importNow()).isEqualTo(3);
        // Read without an error and still not kept: only the import can tell, and it says so.
        verify(outcomes).refused(Dataset.TOWNS, "OpenStreetMap returned 1 municipalities where there were 3");

        given(feed.towns()).willReturn(List.of());
        assertThat(imports.importNow()).isEqualTo(3);
        verify(outcomes).refused(Dataset.TOWNS, "OpenStreetMap returned 0 municipalities where there were 3");
        verify(outcomes, never()).succeeded(Dataset.TOWNS);

        assertThat(towns.find("legutio")).isPresent();
    }

    @Test
    void tellsTwoTownsOfOneNameApartByTheirProvince() {
        // The larger keeps the plain slug.
        given(feed.towns())
                .willReturn(List.of(
                        new FeedTown("01901", "Villabona", List.of(), 300, square(-2.9, 42.8, 0.1)),
                        new FeedTown("20075", "Villabona", List.of(), 5_900, square(-2.1, 43.1, 0.1)),
                        BILBAO));

        imports.importNow();

        assertThat(towns.find("villabona")).map(Town::province).contains(Province.GIPUZKOA);
        assertThat(towns.find("villabona-araba")).map(Town::province).contains(Province.ARABA);
    }

    @Test
    void replacesEveryTownWithANewImports() {
        given(feed.towns())
                .willReturn(IntStream.range(0, 3)
                        .mapToObj(i ->
                                new FeedTown("4800" + i, "Herri " + i, List.of(), null, square(-3 + 0.1 * i, 43, 0.1)))
                        .toList());

        imports.importNow();

        assertThat(towns.all()).extracting(Town::slug).containsExactly("herri-0", "herri-1", "herri-2");
        assertThat(towns.find("bilbao")).isEmpty();
    }

    @Test
    void listsEveryTownWithWhatASearchNeeds() {
        assertThat(mvc.get().uri("/api/v1/towns"))
                .hasStatusOk()
                .hasHeader("Cache-Control", "max-age=3600, public")
                .bodyJson()
                .isEqualTo("""
                        [
                          {"slug": "bilbao", "name": "Bilbao", "otherNames": [], "province": "BIZKAIA",
                           "aliases": [], "population": 350975},
                          {"slug": "donostia-san-sebastian", "name": "Donostia/San Sebastián", "otherNames": [],
                           "province": "GIPUZKOA", "aliases": ["san-sebastian", "donostia"], "population": 189507},
                          {"slug": "legutio", "name": "Legutio", "otherNames": ["Villarreal de Álava", "Legutiano"],
                           "province": "ARABA", "aliases": ["villarreal-de-alava", "legutiano"], "population": 1900}
                        ]
                        """);
    }

    @Test
    void servesATownWithTheRectangleAroundItAndItsLimit() {
        assertThat(mvc.get().uri("/api/v1/towns/bilbao"))
                .hasStatusOk()
                .bodyJson()
                .isEqualTo("""
                        {"slug": "bilbao", "name": "Bilbao", "otherNames": [], "province": "BIZKAIA",
                         "bounds": {"minLon": -3.005, "minLat": 43.195, "maxLon": -2.895, "maxLat": 43.305},
                         "outline": {"type": "MultiLineString", "coordinates": [
                           [[-3.0, 43.2], [-2.9, 43.2], [-2.9, 43.3], [-3.0, 43.3], [-3.0, 43.2]]]}}
                        """);
    }

    @Test
    void answersAShorterSlugWithTheTownsOwn() {
        assertThat(mvc.get().uri("/api/v1/towns/san-sebastian"))
                .hasStatusOk()
                .bodyJson()
                .extractingPath("$.slug")
                .isEqualTo("donostia-san-sebastian");
    }

    @Test
    void putsTogetherTheGroundOfAProvincesTowns() {
        // Bilbao and a neighbour that shares a side with it: one ground, without the limit between them.
        given(feed.towns())
                .willReturn(List.of(
                        BILBAO,
                        DONOSTIA,
                        LEGUTIO,
                        new FeedTown("48013", "Barakaldo", List.of(), 100_000, square(-3.1, 43.2, 0.1))));
        imports.importNow();

        assertThat(towns.in(Province.BIZKAIA)).extracting(Town::name).containsExactly("Barakaldo", "Bilbao");
        assertThat(towns.area(Province.BIZKAIA)).hasValueSatisfying(area -> {
            assertThat(area.getNumGeometries()).isEqualTo(1);
            assertThat(area.getArea()).isCloseTo(0.02, org.assertj.core.api.Assertions.within(1e-9));
            assertThat(area.getEnvelopeInternal().getMinX()).isEqualTo(-3.1);
            assertThat(area.getEnvelopeInternal().getMaxX()).isEqualTo(-2.9);
        });
        assertThat(towns.area(Province.GIPUZKOA))
                .map(area -> area.getArea())
                .hasValue(square(-2.0, 43.2, 0.1).getArea());
    }

    @Test
    void servesAProvinceWithItsLimitAndItsTownsUnderAnyOfItsNames() {
        assertThat(mvc.get().uri("/api/v1/provinces/bizkaia"))
                .hasStatusOk()
                .bodyJson()
                .isEqualTo("""
                        {"slug": "bizkaia", "province": "BIZKAIA",
                         "bounds": {"minLon": -3.02, "minLat": 43.18, "maxLon": -2.88, "maxLat": 43.32},
                         "outline": {"type": "MultiLineString", "coordinates": [
                           [[-3.0, 43.2], [-2.9, 43.2], [-2.9, 43.3], [-3.0, 43.3], [-3.0, 43.2]]]},
                         "towns": [{"slug": "bilbao", "name": "Bilbao", "population": 350975}]}
                        """);
        // Álava's page goes by its official name, and is found under either half of it.
        assertThat(mvc.get().uri("/api/v1/provinces/alava"))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    json.assertThat().extractingPath("$.slug").isEqualTo("araba-alava");
                    json.assertThat().extractingPath("$.province").isEqualTo("ARABA");
                    json.assertThat().extractingPath("$.towns[*].name").isEqualTo(List.of("Legutio"));
                });
        assertThat(mvc.get().uri("/api/v1/provinces/navarra"))
                .hasStatus(HttpStatus.NOT_FOUND)
                .bodyJson()
                .extractingPath("$.title")
                .isEqualTo("Province not found");
    }

    @Test
    void answersAnUnknownTownWithProblemDetails() {
        assertThat(mvc.get().uri("/api/v1/towns/atlantis"))
                .hasStatus(HttpStatus.NOT_FOUND)
                .bodyJson()
                .extractingPath("$.title")
                .isEqualTo("Town not found");
    }
}
