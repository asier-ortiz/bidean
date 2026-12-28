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
        // Not the middle of a word.
        assertThat(places.search("barra", 8)).isEmpty();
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
