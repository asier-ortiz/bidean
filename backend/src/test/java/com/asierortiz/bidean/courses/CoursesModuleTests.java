package com.asierortiz.bidean.courses;

import static com.asierortiz.bidean.courses.RoadCourseTests.line;
import static com.asierortiz.bidean.courses.RoadCourseTests.point;
import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;
import static org.awaitility.Awaitility.await;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.times;
import static org.mockito.Mockito.verify;

import com.asierortiz.bidean.TestcontainersConfiguration;
import com.asierortiz.bidean.feeds.FeedPlace;
import com.asierortiz.bidean.feeds.FeedRoadWay;
import com.asierortiz.bidean.feeds.FeedUnavailableException;
import com.asierortiz.bidean.feeds.OpenStreetMapImports;
import com.asierortiz.bidean.feeds.OpenStreetMapImports.Dataset;
import com.asierortiz.bidean.feeds.RoadCourseFeed;
import com.asierortiz.bidean.shared.RoadCode;
import java.time.Clock;
import java.time.Duration;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;

/** The import from a mocked OpenStreetMap feed into PostGIS, and the courses served from it. */
@ApplicationModuleTest
@Import(TestcontainersConfiguration.class)
@TestPropertySource(properties = "bidean.courses.import-on-startup=false")
class CoursesModuleTests {

    static final RoadCode AP68 = RoadCode.valueOf("AP-68");
    static final RoadCode N1 = RoadCode.valueOf("N-1");

    @MockitoBean
    RoadCourseFeed feed;

    /** Where the import says how it went. */
    @MockitoBean
    OpenStreetMapImports outcomes;

    @Autowired
    CourseImport imports;

    @Autowired
    RoadCourses courses;

    @Autowired
    JdbcClient jdbc;

    @Autowired
    JdbcRoadCourses stored;

    @BeforeEach
    void startEmpty() {
        jdbc.sql("DELETE FROM road_course").update();
        jdbc.sql("DELETE FROM place").update();
        jdbc.sql("DELETE FROM trip_place").update();
    }

    @Test
    void mergesEachRoadsWaysAndGoesAlongThem() {
        given(feed.ways())
                .willReturn(List.of(
                        new FeedRoadWay(AP68, 1, line(-2.900, 43.000, -2.895, 43.001, -2.890, 43.000)),
                        new FeedRoadWay(AP68, 2, line(-2.890, 43.000, -2.880, 43.000)),
                        new FeedRoadWay(N1, 3, line(-2.000, 43.100, -1.990, 43.110))));

        assertThat(imports.importNow()).isEqualTo(2);

        // The two ways meet with nothing else there: one stretch.
        assertThat(courses.course(AP68))
                .hasValueSatisfying(
                        course -> assertThat(course.getNumGeometries()).isEqualTo(1));
        assertThat(courses.between(AP68, point(-2.899, 43.0002), point(-2.882, 43.0002)))
                .hasValueSatisfying(along -> assertThat(along.getNumPoints()).isGreaterThan(3));
        assertThat(courses.onto(N1, point(-1.995, 43.1052))).isPresent();
        assertThat(courses.course(RoadCode.valueOf("BI-631"))).isEmpty();
        assertThat(jdbc.sql("SELECT ways FROM road_course WHERE road = 'AP-68'")
                        .query(Integer.class)
                        .single())
                .isEqualTo(2);
    }

    @Test
    void namesEachEndOfARoadAfterThePlaceNearestToIt() {
        given(feed.ways()).willReturn(List.of(new FeedRoadWay(AP68, 1, line(-2.900, 43.000, -2.880, 43.000))));
        given(feed.places())
                .willReturn(List.of(
                        PlacesTests.place("Zuia", FeedPlace.Kind.VILLAGE, -2.901, 43.001),
                        PlacesTests.place("Urkabustaiz", FeedPlace.Kind.VILLAGE, -2.879, 43.002)));

        imports.importNow();

        assertThat(courses.ends(AP68))
                .hasValueSatisfying(ends -> assertThat(
                                List.of(ends.one().place(), ends.other().place()))
                        .containsExactlyInAnyOrder("Zuia", "Urkabustaiz"));
        assertThat(jdbc.sql("SELECT count(*) FROM place").query(Integer.class).single())
                .isEqualTo(2);
    }

    @Test
    void keepsTheDistrictsApartFromThePlacesThatNameTheRoadsEnds() {
        given(feed.ways()).willReturn(List.of(new FeedRoadWay(AP68, 1, line(-2.900, 43.000, -2.880, 43.000))));
        FeedPlace zuia = PlacesTests.place("Zuia", FeedPlace.Kind.VILLAGE, -2.901, 43.001);
        FeedPlace lakua = PlacesTests.place("Lakua", FeedPlace.Kind.QUARTER, -2.879, 43.002);
        given(feed.places())
                .willReturn(List.of(
                        new FeedPlace(zuia.name(), zuia.kind(), zuia.location(), List.of("Zuya")),
                        new FeedPlace(
                                lakua.name(), lakua.kind(), lakua.location(), List.of("Lacua", "Lakua-Arriaga"))));

        imports.importNow();

        // Each with what else it is called, to be searched by.
        assertThat(courses.places())
                .extracting(place -> place.name() + " " + place.otherNames())
                .containsExactlyInAnyOrder("Zuia [Zuya]", "Lakua [Lacua, Lakua-Arriaga]");
        assertThat(count("place")).isEqualTo(1);
        assertThat(count("trip_place")).isEqualTo(1);
        // The end by the quarter is named after the village, 1.6 km from it: a district names none.
        assertThat(courses.ends(AP68))
                .hasValueSatisfying(ends -> assertThat(
                                List.of(ends.one().place(), ends.other().place()))
                        .containsOnly("Zuia"));
    }

    @Test
    void readsThePlacesAloneAtStartupWhenTheStoredOnesAreFromBeforeASortOfThemWasAskedFor() {
        FeedPlace zuia = PlacesTests.place("Zuia", FeedPlace.Kind.VILLAGE, -2.901, 43.001);
        FeedPlace lakua = PlacesTests.place("Lakua", FeedPlace.Kind.QUARTER, -2.879, 43.002);
        FeedPlace hospital = PlacesTests.place("Txagorritxuko ospitalea", FeedPlace.Kind.HOSPITAL, -2.690, 42.853);
        given(feed.ways()).willReturn(List.of(new FeedRoadWay(AP68, 1, line(-2.900, 43.000, -2.880, 43.000))));
        given(feed.places())
                // As a version from before the districts read them, and as one from before the hospitals.
                .willReturn(List.of(zuia))
                .willReturn(List.of(zuia, lakua))
                .willReturn(List.of(zuia, lakua, hospital));
        imports.importNow();
        assertThat(stored.hasEverySortOfPlace()).isFalse();

        // A version that asks for the districts starts over what an older one imported.
        CourseImport started = new CourseImport(feed, stored, outcomes, Duration.ofDays(30), true, Clock.systemUTC());
        started.loadAndImportIfNone();

        // Done on a thread of its own: served once it has been stored and read back.
        await().atMost(Duration.ofSeconds(10)).until(() -> courses.places().size() == 2);
        assertThat(courses.places()).extracting(FeedPlace::name).containsExactlyInAnyOrder("Zuia", "Lakua");
        // With the districts and without anything that is driven to, a sort is still missing.
        assertThat(stored.hasEverySortOfPlace()).isFalse();

        started.loadAndImportIfNone();
        await().atMost(Duration.ofSeconds(10)).until(() -> courses.places().size() == 3);
        assertThat(stored.hasEverySortOfPlace()).isTrue();
        assertThat(count("place")).isEqualTo(1);
        assertThat(count("trip_place")).isEqualTo(2);
        // The roads were asked for once: they keep their month.
        verify(feed, times(1)).ways();

        // And nothing is asked for at the next start.
        started.loadAndImportIfNone();
        verify(feed, times(3)).places();
    }

    @Test
    void asksForThePlacesAgainAtNightWhileASortOfThemIsMissing() {
        FeedPlace zuia = PlacesTests.place("Zuia", FeedPlace.Kind.VILLAGE, -2.901, 43.001);
        FeedPlace lakua = PlacesTests.place("Lakua", FeedPlace.Kind.QUARTER, -2.879, 43.002);
        FeedPlace hospital = PlacesTests.place("Txagorritxuko ospitalea", FeedPlace.Kind.HOSPITAL, -2.690, 42.853);
        given(feed.ways()).willReturn(List.of(new FeedRoadWay(AP68, 1, line(-2.900, 43.000, -2.880, 43.000))));
        given(feed.places())
                // What an older version read, then OpenStreetMap not answering, then all there is.
                .willReturn(List.of(zuia))
                .willThrow(new FeedUnavailableException("OpenStreetMap (Overpass) unavailable", null))
                .willReturn(List.of(zuia, lakua, hospital));
        imports.importNow();

        // The roads were imported today and are not due; the places are asked for, and none comes.
        imports.importWhenDue();
        assertThat(courses.places()).extracting(FeedPlace::name).containsExactly("Zuia");
        assertThat(stored.hasEverySortOfPlace()).isFalse();

        // The night after, they do.
        imports.importWhenDue();
        assertThat(courses.places()).hasSize(3);
        assertThat(stored.hasEverySortOfPlace()).isTrue();
        verify(feed, times(1)).ways();

        // And with every sort there, nothing is asked for until the roads are due.
        imports.importWhenDue();
        verify(feed, times(3)).places();
    }

    @Test
    void passesOverAStoredPlaceOfAKindThatOnlyALaterVersionKnows() {
        for (String table : List.of("place", "trip_place")) {
            jdbc.sql(
                            "INSERT INTO " + table
                                    + " (name, kind, location) VALUES ('Loiu', 'AERODROME', ST_SetSRID(ST_MakePoint(-2.9, 43.3), 4326))")
                    .update();
        }
        jdbc.sql(
                        "INSERT INTO place (name, kind, location) VALUES ('Zuia', 'VILLAGE', ST_SetSRID(ST_MakePoint(-2.9, 43.0), 4326))")
                .update();

        stored.load();

        assertThat(courses.places()).extracting(FeedPlace::name).containsExactly("Zuia");
    }

    private int count(String table) {
        return jdbc.sql("SELECT count(*) FROM " + table).query(Integer.class).single();
    }

    @Test
    void keepsTheCoursesThereWereWhenOpenStreetMapReturnsNothing() {
        given(feed.ways())
                .willReturn(List.of(new FeedRoadWay(AP68, 1, line(-2.900, 43.000, -2.880, 43.000))))
                .willReturn(List.of());

        imports.importNow();
        assertThat(imports.importNow()).isZero();

        assertThat(courses.course(AP68)).isPresent();
        // One import kept and one not: each says so where the feeds' health is shown.
        verify(outcomes).succeeded(Dataset.ROADS);
        verify(outcomes).refused(Dataset.ROADS, "OpenStreetMap returned no roads");
    }

    @Test
    void saysThatOpenStreetMapCouldNotBeRead() {
        FeedUnavailableException down = new FeedUnavailableException("OpenStreetMap (Overpass) unavailable", null);
        given(feed.ways()).willThrow(down);

        assertThatExceptionOfType(FeedUnavailableException.class).isThrownBy(imports::importNow);

        verify(outcomes).failed(Dataset.ROADS, down);
        verify(outcomes, never()).succeeded(Dataset.ROADS);
    }
}
