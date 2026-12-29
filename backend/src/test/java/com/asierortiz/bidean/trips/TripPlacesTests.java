package com.asierortiz.bidean.trips;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.mock;

import com.asierortiz.bidean.courses.RoadCourses;
import com.asierortiz.bidean.feeds.FeedPlace;
import com.asierortiz.bidean.feeds.FeedPlace.Kind;
import com.asierortiz.bidean.towns.Province;
import com.asierortiz.bidean.towns.Town;
import com.asierortiz.bidean.towns.TownAreas;
import com.asierortiz.bidean.trips.Place.PlaceTown;
import java.time.Clock;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.locationtech.jts.geom.Coordinate;
import org.locationtech.jts.geom.Geometry;
import org.locationtech.jts.geom.GeometryFactory;
import org.locationtech.jts.geom.PrecisionModel;

/** The places a drive may start or end at: what each goes by, and which ones a name means. */
class TripPlacesTests {

    static final GeometryFactory WGS84 = new GeometryFactory(new PrecisionModel(), 4326);

    static final Town IBARRA = new Town("ibarra", "Ibarra", List.of(), Province.GIPUZKOA);
    static final Town OROZKO = new Town("orozko", "Orozko", List.of(), Province.BIZKAIA);
    static final Town ARAMAIO = new Town("aramaio", "Aramaio", List.of(), Province.ARABA);
    static final Town AGURAIN = new Town("agurain-salvatierra", "Agurain/Salvatierra", List.of(), Province.ARABA);
    static final Town VITORIA = new Town("vitoria-gasteiz", "Vitoria-Gasteiz", List.of(), Province.ARABA);
    static final Town ABADINO = new Town("abadino", "Abadiño", List.of(), Province.BIZKAIA);
    static final Town ANANA = new Town("anana", "Añana", List.of(), Province.ARABA);

    final RoadCourses courses = mock(RoadCourses.class);
    final TownAreas towns = mock(TownAreas.class);
    final TripPlaces places = new TripPlaces(courses, towns, Clock.systemUTC());

    /** Which municipality each place lies in, by where it is. */
    final Map<Coordinate, Town> ground = new HashMap<>();

    final List<FeedPlace> imported = new ArrayList<>();

    @BeforeEach
    void somePlaces() {
        given(courses.places()).willReturn(imported);
        given(towns.all()).willReturn(List.of(IBARRA, OROZKO, ARAMAIO, AGURAIN, VITORIA, ABADINO, ANANA));
        given(towns.crossedBy(any())).willAnswer(asked -> {
            Town town = ground.get(asked.<Geometry>getArgument(0).getCoordinate());
            return town == null ? List.of() : List.of(town);
        });
        place("Vitoria-Gasteiz", Kind.CITY, -2.6727, 42.8467, VITORIA);
        place("Agurain/Salvatierra", Kind.TOWN, -2.3893, 42.8520, AGURAIN);
        place("Salinas de Añana/Gesaltza Añana", Kind.VILLAGE, -2.9853, 42.8003, ANANA);
        // Six places are called Ibarra in the real import: a town in Gipuzkoa and hamlets elsewhere.
        place("Ibarra", Kind.HAMLET, -2.57, 43.05, ARAMAIO);
        place("Ibarra", Kind.TOWN, -2.065, 43.131, IBARRA);
        place("Ibarra", Kind.HAMLET, -2.76, 43.10, OROZKO);
        // Two villages of one name, neither the name of its municipality, and one larger than the other.
        place("Mendiola", Kind.HAMLET, -2.615, 43.155, ABADINO);
        place("Mendiola", Kind.VILLAGE, -2.655, 42.815, VITORIA);
        // Two of one name that nothing tells apart: no municipality is known where they are.
        place("San Roman", Kind.HAMLET, -2.30, 42.90, null);
        place("San Roman", Kind.HAMLET, -2.20, 42.80, null);
    }

    @Test
    void namesAPlaceByItsSlugWithTheMunicipalityItLiesIn() {
        assertThat(places.find("agurain-salvatierra"))
                .contains(new Place(
                        "agurain-salvatierra",
                        "Agurain/Salvatierra",
                        List.of(),
                        Place.Kind.TOWN,
                        new PlaceTown("agurain-salvatierra", "Agurain/Salvatierra"),
                        Province.ARABA,
                        -2.3893,
                        42.852));
        assertThat(places.find("bilbao")).isEmpty();
    }

    @Test
    void tellsPlacesOfOneNameApartByTheirMunicipality() {
        // The one its municipality is named after keeps the name alone.
        assertThat(places.find("ibarra")).hasValueSatisfying(place -> {
            assertThat(place.kind()).isEqualTo(Place.Kind.TOWN);
            assertThat(place.town()).isEqualTo(new PlaceTown("ibarra", "Ibarra"));
        });
        assertThat(places.find("ibarra-orozko"))
                .hasValueSatisfying(place -> assertThat(place.province()).isEqualTo(Province.BIZKAIA));
        assertThat(places.find("ibarra-aramaio")).isPresent();
        // The larger of two keeps it where neither is its municipality's own name.
        assertThat(places.find("mendiola"))
                .hasValueSatisfying(place -> assertThat(place.kind()).isEqualTo(Place.Kind.VILLAGE));
        assertThat(places.find("mendiola-abadino")).isPresent();
    }

    @Test
    void numbersThePlacesOfOneNameThatNothingTellsApart() {
        // From west to east, so that each keeps its number from one import to the next.
        assertThat(places.find("san-roman-2"))
                .hasValueSatisfying(place -> assertThat(place.longitude()).isEqualTo(-2.30));
        assertThat(places.find("san-roman-3"))
                .hasValueSatisfying(place -> assertThat(place.longitude()).isEqualTo(-2.20));
        assertThat(places.find("san-roman")).isEmpty();
    }

    @Test
    void findsThePlacesWithAWordThatStartsWithWhatWasTyped() {
        // The largest first, and then from west to east.
        assertThat(places.search("iba", 8))
                .extracting(Place::slug)
                .containsExactly("ibarra", "ibarra-orozko", "ibarra-aramaio");
        // Either name of a bilingual one, whatever its case and accents.
        assertThat(places.search("SALVA", 8)).extracting(Place::slug).containsExactly("agurain-salvatierra");
        assertThat(places.search("anana", 8))
                .extracting(Place::name)
                .containsExactly("Salinas de Añana/Gesaltza Añana");
        assertThat(places.search("vitoria gas", 8)).extracting(Place::slug).containsExactly("vitoria-gasteiz");
        assertThat(places.search("gasteiz", 8)).extracting(Place::slug).containsExactly("vitoria-gasteiz");
        // Not the middle of a word, for so few letters as are within many names.
        assertThat(places.search("bar", 8)).isEmpty();
    }

    @Test
    void findsLastThePlacesWithFourLettersOrMorePastTheStartOfAWord() {
        // The Basque name has an E that the Spanish one has not: Rekalde, Errekaldeberri.
        place("Errekaldeberri", Kind.NEIGHBOURHOOD, -2.94, 43.25, null);
        place("Rekaldea", Kind.HAMLET, -2.50, 43.10, null);

        assertThat(places.search("rekalde", 8)).extracting(Place::name).containsExactly("Rekaldea", "Errekaldeberri");
        assertThat(places.search("barra", 8)).extracting(Place::slug).contains("ibarra");
        assertThat(places.search("eka", 8)).isEmpty();
    }

    @Test
    void takesInTheDistrictsOfACityWithTheMunicipalityTheyArePartOf() {
        place("Lakua", Kind.QUARTER, -2.683, 42.864, VITORIA);
        place("Zaramaga", Kind.SUBURB, -2.666, 42.859, VITORIA);

        assertThat(places.find("lakua")).hasValueSatisfying(place -> {
            assertThat(place.kind()).isEqualTo(Place.Kind.QUARTER);
            assertThat(place.town()).isEqualTo(new PlaceTown("vitoria-gasteiz", "Vitoria-Gasteiz"));
            assertThat(place.province()).isEqualTo(Province.ARABA);
        });
        assertThat(places.search("zara", 8)).extracting(Place::slug).containsExactly("zaramaga");
    }

    @Test
    void findsAPlaceByWhatElseItIsCalled() {
        // The old town of Bilbao as OpenStreetMap names it, and what it is in Spanish.
        imported.add(new FeedPlace(
                "Zazpikaleak",
                Kind.NEIGHBOURHOOD,
                WGS84.createPoint(new Coordinate(-2.923, 43.258)),
                List.of("Casco Viejo", "Zazpi Kaleak", "ZAZPIKALEAK")));
        // One whose other names are the halves of the one it goes by: nothing more to call it.
        imported.add(new FeedPlace(
                "Arrasate/Mondragón",
                Kind.TOWN,
                WGS84.createPoint(new Coordinate(-2.4898, 43.0645)),
                List.of("Mondragón", "Arrasate", "Mondragon")));

        assertThat(places.search("casco", 8)).extracting(Place::name).containsExactly("Zazpikaleak");
        assertThat(places.search("VIEJO", 8)).extracting(Place::name).containsExactly("Zazpikaleak");
        assertThat(places.search("zazpi ka", 8)).extracting(Place::name).containsExactly("Zazpikaleak");
        // It keeps the name it goes by, and says the others apart from it, each once.
        assertThat(places.find("zazpikaleak"))
                .hasValueSatisfying(
                        place -> assertThat(place.otherNames()).containsExactly("Casco Viejo", "Zazpi Kaleak"));
        assertThat(places.find("arrasate-mondragon"))
                .hasValueSatisfying(place -> assertThat(place.otherNames()).isEmpty());
    }

    @Test
    void listsAPlaceCalledSoByAnotherNameRightAfterTheOnesThatGoByIt() {
        place("Santiago", Kind.HAMLET, -2.40, 43.10, ARAMAIO);
        imported.add(new FeedPlace(
                "Done Jakue", Kind.SUBURB, WGS84.createPoint(new Coordinate(-2.665, 42.850)), List.of("Santiago")));
        place("Santiagomendi", Kind.HAMLET, -1.95, 43.27, null);
        // A town with an old title that starts alike, as Muskiz was San Julián de Musques.
        imported.add(new FeedPlace(
                "Muskiz", Kind.TOWN, WGS84.createPoint(new Coordinate(-3.11, 43.32)), List.of("Santiago de Musques")));

        // Both are Santiago to whoever types it: the one that goes by it, then the one also called so,
        // and only then what starts with it, by its own name before by another.
        assertThat(places.search("santiago", 8))
                .extracting(Place::name)
                .containsExactly("Santiago", "Done Jakue", "Santiagomendi", "Muskiz");
    }

    @Test
    void listsTheDistrictsAfterTheVillagesAndBeforeTheHamlets() {
        place("Aranguren", Kind.HAMLET, -2.60, 43.06, ARAMAIO);
        place("Aranbizkarra", Kind.NEIGHBOURHOOD, -2.660, 42.853, VITORIA);
        place("Arantzabela", Kind.QUARTER, -2.650, 42.852, VITORIA);
        place("Arana", Kind.SUBURB, -2.655, 42.848, VITORIA);
        place("Araia", Kind.VILLAGE, -2.31, 42.89, null);

        // More people live in a district of a city than in a hamlet, and look for it.
        assertThat(places.search("ara", 8))
                .extracting(Place::name)
                .containsExactly("Araia", "Arana", "Arantzabela", "Aranbizkarra", "Aranguren");
    }

    @Test
    void leavesAPlaceOfItsOwnTheSlugItHadBeforeTheDistrictsCame() {
        // A hamlet that was the only Arana, and the suburb of Vitoria-Gasteiz of that name.
        place("Arana", Kind.SUBURB, -2.655, 42.848, VITORIA);
        place("Arana", Kind.HAMLET, -2.25, 42.70, AGURAIN);

        assertThat(places.find("arana"))
                .hasValueSatisfying(place -> assertThat(place.kind()).isEqualTo(Place.Kind.HAMLET));
        assertThat(places.find("arana-vitoria-gasteiz"))
                .hasValueSatisfying(place -> assertThat(place.kind()).isEqualTo(Place.Kind.SUBURB));
        // Listed the other way round.
        assertThat(places.search("arana", 8)).extracting(Place::slug).containsExactly("arana-vitoria-gasteiz", "arana");
    }

    @Test
    void leavesOutADistrictThatIsAPlaceOfItsMunicipalityMappedTwice() {
        // Abetxuko as OpenStreetMap holds it: a hamlet of Vitoria-Gasteiz and, 550 m away, a suburb of it.
        place("Abetxuko", Kind.SUBURB, -2.6830, 42.8810, VITORIA);
        place("Abetxuko", Kind.HAMLET, -2.6790, 42.8770, VITORIA);
        // A quarter and a neighbourhood of one name, 50 m apart: the larger of the two stays.
        place("Coronación", Kind.NEIGHBOURHOOD, -2.6780, 42.8500, VITORIA);
        place("Coronación", Kind.QUARTER, -2.6785, 42.8503, VITORIA);
        // And two kilometres apart, as San Ignazio is in Bilbao: the neighbourhood is part of the quarter.
        place("San Ignazio", Kind.QUARTER, -2.6900, 42.8600, VITORIA);
        place("San Ignazio", Kind.NEIGHBOURHOOD, -2.6900, 42.8780, VITORIA);

        assertThat(places.search("abetxuko", 8)).extracting(Place::kind).containsExactly(Place.Kind.HAMLET);
        assertThat(places.find("abetxuko")).isPresent();
        assertThat(places.find("abetxuko-vitoria-gasteiz")).isEmpty();
        assertThat(places.search("coronacion", 8)).extracting(Place::kind).containsExactly(Place.Kind.QUARTER);
        assertThat(places.search("san ignazio", 8)).extracting(Place::kind).containsExactly(Place.Kind.QUARTER);
    }

    @Test
    void keepsTwoDistrictsOfOneNameThatAreTwoPlaces() {
        // Two kilometres apart within one municipality and of one kind, as the three called La Iglesia
        // in Ayala/Aiara.
        place("La Iglesia", Kind.NEIGHBOURHOOD, -2.60, 43.04, ARAMAIO);
        place("La Iglesia", Kind.NEIGHBOURHOOD, -2.60, 43.06, ARAMAIO);
        // A hamlet and a neighbourhood of its name five kilometres from it: two places as well.
        place("San Miguel", Kind.HAMLET, -2.95, 42.80, ANANA);
        place("San Miguel", Kind.NEIGHBOURHOOD, -2.95, 42.85, ANANA);
        // And as near as can be, each on its side of a municipal limit.
        place("Venta", Kind.NEIGHBOURHOOD, -2.7000, 43.0000, OROZKO);
        place("Venta", Kind.NEIGHBOURHOOD, -2.7010, 43.0000, ARAMAIO);

        assertThat(places.search("la iglesia", 8))
                .extracting(Place::slug)
                .containsExactly("la-iglesia-aramaio", "la-iglesia-aramaio-2");
        assertThat(places.search("venta", 8)).extracting(Place::slug).containsExactly("venta-aramaio", "venta-orozko");
        // The hamlet keeps the name alone, and the neighbourhood is listed first.
        assertThat(places.search("san miguel", 8))
                .extracting(Place::slug)
                .containsExactly("san-miguel-anana", "san-miguel");
    }

    @Test
    void takesInWhatIsDrivenToAndNotLivedIn() {
        imported.add(new FeedPlace(
                "Txagorritxuko ospitalea",
                Kind.HOSPITAL,
                WGS84.createPoint(new Coordinate(-2.690, 42.853)),
                List.of("Hospital de Txagorritxu")));
        ground.put(new Coordinate(-2.690, 42.853), VITORIA);
        place("Txagorritxu", Kind.SUBURB, -2.688, 42.852, VITORIA);
        place("Txagorri", Kind.HAMLET, -2.50, 43.00, null);

        // After the districts and before the hamlets, by either of its names.
        assertThat(places.search("txagorri", 8))
                .extracting(Place::name)
                .containsExactly("Txagorri", "Txagorritxu", "Txagorritxuko ospitalea");
        assertThat(places.search("txagorritx", 8))
                .extracting(Place::kind)
                .containsExactly(Place.Kind.SUBURB, Place.Kind.HOSPITAL);
        assertThat(places.search("hospital", 8)).extracting(Place::slug).containsExactly("txagorritxuko-ospitalea");
        // A word for each one typed is enough, whatever lies between them and in whatever order.
        assertThat(places.search("hospital txago", 8))
                .extracting(Place::slug)
                .containsExactly("txagorritxuko-ospitalea");
        assertThat(places.search("txagorritxu hosp", 8))
                .extracting(Place::slug)
                .containsExactly("txagorritxuko-ospitalea");
        assertThat(places.search("hospital basurto", 8)).isEmpty();
        assertThat(places.find("txagorritxuko-ospitalea")).hasValueSatisfying(place -> {
            assertThat(place.kind()).isEqualTo(Place.Kind.HOSPITAL);
            assertThat(place.town()).isEqualTo(new PlaceTown("vitoria-gasteiz", "Vitoria-Gasteiz"));
        });
    }

    @Test
    void leavesOutWhatIsDrivenToWhereNoMunicipalityIsKnownAndWhatIsMappedTwice() {
        // A dock out in a bay: nothing would say where it is.
        place("Muelle A-2", Kind.INDUSTRIAL, -3.05, 43.36, null);
        // A hospital mapped as its grounds and as a point within them, 200 m apart.
        place("Zumarragako Ospitalea", Kind.HOSPITAL, -2.3150, 43.0940, IBARRA);
        place("Zumarragako Ospitalea", Kind.HOSPITAL, -2.3150, 43.0958, IBARRA);
        // A hamlet where nothing is known stays, as it always did.
        place("Muelle", Kind.HAMLET, -3.06, 43.37, null);

        assertThat(places.search("muelle", 8)).extracting(Place::kind).containsExactly(Place.Kind.HAMLET);
        assertThat(places.search("zumarragako", 8)).hasSize(1);
    }

    @Test
    void putsThePlaceCalledJustThatBeforeThoseThatStartWithIt() {
        place("San", Kind.HAMLET, -2.10, 43.00, null);

        assertThat(places.search("san", 8))
                .extracting(Place::slug)
                .containsExactly("san", "san-roman-2", "san-roman-3");
    }

    @Test
    void findsNothingForLessThanTwoLettersAndNoMoreThanAsked() {
        assertThat(places.search("i", 8)).isEmpty();
        assertThat(places.search("  ", 8)).isEmpty();
        assertThat(places.search("iba", 2)).hasSize(2);
    }

    @Test
    void takesInTheNextImport() {
        assertThat(places.find("amurrio")).isEmpty();

        given(courses.places()).willReturn(List.of(feedPlace("Amurrio", Kind.TOWN, -3.0003, 43.0522)));

        assertThat(places.find("amurrio")).isPresent();
        assertThat(places.find("ibarra")).isEmpty();
    }

    private void place(String name, Kind kind, double longitude, double latitude, Town town) {
        FeedPlace place = feedPlace(name, kind, longitude, latitude);
        imported.add(place);
        if (town != null) {
            ground.put(place.location().getCoordinate(), town);
        }
    }

    private static FeedPlace feedPlace(String name, Kind kind, double longitude, double latitude) {
        return new FeedPlace(name, kind, WGS84.createPoint(new Coordinate(longitude, latitude)));
    }
}
