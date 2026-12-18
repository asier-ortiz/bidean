package com.asierortiz.bidean.towns;

import static org.assertj.core.api.Assertions.assertThat;

import com.asierortiz.bidean.towns.TownIndex.Entry;
import com.asierortiz.bidean.towns.TownIndex.Stored;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.MultiPolygon;
import org.locationtech.jts.geom.Polygon;
import org.locationtech.jts.geom.PrecisionModel;

/** Finding a town by slug, by the names the feeds give it, and by place. */
class TownIndexTests {

    static final GeometryFactory WGS84 = new GeometryFactory(new PrecisionModel(), 4326);

    /** Four towns side by side from west to east, each a tenth of a degree wide. */
    final TownIndex index = new TownIndex(List.of(
            town("donostia-san-sebastian", "Donostia/San Sebastián", List.of("San Sebastián", "Donostia"), "20069", 0),
            town("agurain-salvatierra", "Agurain/Salvatierra", List.of("Salvatierra", "Agurain"), "01051", 1),
            town("legutio", "Legutio", List.of("Villarreal de Álava", "Legutiano"), "01058", 2),
            town("ezkio-itsaso", "Ezkio-Itsaso", List.of(), "20033", 3),
            town("itsaso", "Itsaso", List.of(), "20907", 4)));

    @Test
    void writesANameAsAUrlWould() {
        assertThat(TownIndex.slug("Donostia/San Sebastián")).isEqualTo("donostia-san-sebastian");
        assertThat(TownIndex.slug("Donostia-San Sebastián")).isEqualTo("donostia-san-sebastian");
        assertThat(TownIndex.slug("ARRASATE / MONDRAGÓN")).isEqualTo("arrasate-mondragon");
        assertThat(TownIndex.slug("Urduña-Orduña")).isEqualTo("urduna-orduna");
        assertThat(TownIndex.slug(" Güeñes ")).isEqualTo("guenes");
    }

    @Test
    void findsATownUnderItsShorterSlugsToo() {
        assertThat(index.find("donostia-san-sebastian"))
                .map(TownIndexTests::slug)
                .contains("donostia-san-sebastian");
        assertThat(index.find("donostia")).map(TownIndexTests::slug).contains("donostia-san-sebastian");
        assertThat(index.find("san-sebastian")).map(TownIndexTests::slug).contains("donostia-san-sebastian");
        assertThat(index.find("legutiano")).map(TownIndexTests::slug).contains("legutio");
        assertThat(index.find("bilbao")).isEmpty();
    }

    @Test
    void givesNoTownAShorterSlugThatIsAnothersOwn() {
        // "Itsaso" is a town; half of Ezkio-Itsaso's name is not a way to that one.
        TownIndex twoClaims = new TownIndex(List.of(
                town("ezkio-itsaso", "Ezkio/Itsaso", List.of(), "20033", 0),
                town("itsaso", "Itsaso", List.of(), "20907", 1),
                town("ribera-alta", "Ribera Alta", List.of("Ribera"), "01046", 2),
                town("ribera-baja", "Ribera Baja", List.of("Ribera"), "01047", 3)));

        assertThat(twoClaims.find("itsaso")).map(TownIndexTests::slug).contains("itsaso");
        assertThat(twoClaims.find("ezkio")).map(TownIndexTests::slug).contains("ezkio-itsaso");
        // Claimed by two: nobody's.
        assertThat(twoClaims.find("ribera")).isEmpty();
    }

    @Test
    void knowsTheTownAFeedMeansHoweverItSpellsIt() {
        assertThat(index.named("Donostia-San Sebastián"))
                .map(TownIndexTests::slug)
                .contains("donostia-san-sebastian");
        assertThat(index.named("DONOSTIA/SAN SEBASTIÁN"))
                .map(TownIndexTests::slug)
                .contains("donostia-san-sebastian");
        // The two names the other way round.
        assertThat(index.named("Salvatierra/Agurain")).map(TownIndexTests::slug).contains("agurain-salvatierra");
        // One of the two in a spelling OpenStreetMap does not have.
        assertThat(index.named("Salvatierra/Agurayn")).map(TownIndexTests::slug).contains("agurain-salvatierra");
        // The name it had.
        assertThat(index.named("Legutiano")).map(TownIndexTests::slug).contains("legutio");
    }

    @Test
    void doesNotGuessBetweenTwoTowns() {
        assertThat(index.named("Legutio/Itsaso")).isEmpty();
        assertThat(index.named("Temiño")).isEmpty();
    }

    @Test
    void takesHalfACompoundNameForItsTownOnlyWhenBothHalvesAgree() {
        assertThat(index.named("Sebastián San-Donostia")).isEmpty();
        assertThat(index.named("Salvatierra-Agurain")).map(TownIndexTests::slug).contains("agurain-salvatierra");
        // "Itsaso" alone is another town: a new compound of it says nothing.
        assertThat(index.named("Itsaso-Berria")).isEmpty();
    }

    @Test
    void tellsTheTownsAPointLiesInAndALineRunsThrough() {
        assertThat(index.crossedBy(WGS84.createPoint(new Coordinate(-2.95, 43.05))))
                .extracting(TownIndexTests::slug)
                .containsExactly("donostia-san-sebastian");
        assertThat(index.crossedBy(WGS84.createLineString(
                        new Coordinate[] {new Coordinate(-2.95, 43.05), new Coordinate(-2.75, 43.05)})))
                .extracting(TownIndexTests::slug)
                .containsExactly("agurain-salvatierra", "donostia-san-sebastian", "legutio");
        assertThat(index.crossedBy(WGS84.createPoint(new Coordinate(-5, 40)))).isEmpty();
        assertThat(index.crossedBy(WGS84.createPoint())).isEmpty();
    }

    @Test
    void listsTownsByNameWithTheOtherNamesTheirOwnDoesNotShow() {
        assertThat(index.entries())
                .extracting(entry -> entry.town().name())
                .containsExactly("Agurain/Salvatierra", "Donostia/San Sebastián", "Ezkio-Itsaso", "Itsaso", "Legutio");
        assertThat(index.find("donostia")).hasValueSatisfying(entry -> {
            assertThat(entry.town().otherNames()).isEmpty();
            assertThat(entry.town().province()).isEqualTo(Province.GIPUZKOA);
            assertThat(entry.aliases()).containsExactly("san-sebastian", "donostia");
        });
        assertThat(index.find("legutio"))
                .hasValueSatisfying(entry ->
                        assertThat(entry.town().otherNames()).containsExactly("Villarreal de Álava", "Legutiano"));
    }

    private static String slug(Entry entry) {
        return entry.town().slug();
    }

    /** A town a tenth of a degree square, the {@code column}-th from longitude -3 eastwards. */
    static Stored town(String slug, String name, List<String> otherNames, String ineCode, int column) {
        return new Stored(slug, name, otherNames, ineCode, 1000 * (column + 1), square(-3 + 0.1 * column, 43, 0.1));
    }

    static MultiPolygon square(double lon, double lat, double side) {
        Polygon polygon = WGS84.createPolygon(new Coordinate[] {
            new Coordinate(lon, lat),
            new Coordinate(lon + side, lat),
            new Coordinate(lon + side, lat + side),
            new Coordinate(lon, lat + side),
            new Coordinate(lon, lat)
        });
        return WGS84.createMultiPolygon(new Polygon[] {polygon});
    }
}
