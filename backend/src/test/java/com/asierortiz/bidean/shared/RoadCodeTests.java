package com.asierortiz.bidean.shared;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

import java.util.List;
import java.util.stream.Stream;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.junit.jupiter.params.provider.ValueSource;

class RoadCodeTests {

    @ParameterizedTest(name = "\"{0}\" is {1}")
    @CsvSource(
            delimiter = '|',
            value = {
                "A-1       | A-1",
                "'AP-1 '   | AP-1", // the REST API publishes it with a trailing space
                "A8        | A-8", // cameras drop the hyphen
                "N - 634   | N-634",
                "N-637     | BI-30", // renamed: the Txorierri corridor is still published under both
                "bi10      | A-8", // the official name of the A-8's stretch through Bilbao
                "AP-636    | A-636", // the map's name for the autovía the feed calls A-636
                "gi632     | A-636", // and the one it had before, which its camera keeps
                "bi-30     | BI-30",
                "GI-2632   | GI-2632",
                "N-I       | N-1", // DATEX keeps the Roman numerals of the old national roads
                "N-VI      | N-6",
                "A-2124    | A-2124",
                "N-121-A   | N-121A", // OpenStreetMap hyphenates the letter of a branch road
                "N121A     | N-121A",
            })
    void normalisesEverySpellingFoundInTheFeeds(String raw, String expected) {
        assertThat(RoadCode.parse(raw)).contains(new RoadCode(expected));
    }

    @ParameterizedTest
    @ValueSource(strings = {"", "  ", "A.MANTENIMIENTO", "Andia 0091", "NO DISPONIBLE", "12"})
    void rejectsWhatIsNotARoad(String raw) {
        assertThat(RoadCode.parse(raw)).isEmpty();
        assertThatIllegalArgumentException().isThrownBy(() -> RoadCode.valueOf(raw));
    }

    @Test
    void keepsMotorwaysAndTheirTollVersionsApart() {
        assertThat(RoadCode.parse("A-8")).isNotEqualTo(RoadCode.parse("AP-8"));
    }

    @Test
    void sortsByPrefixThenNumber() {
        List<RoadCode> roads = Stream.of("N-622", "A-15", "AP-68", "A-8", "BI-30", "A-1", "AP-8", "GI-2632", "N-1")
                .map(RoadCode::valueOf)
                .sorted()
                .toList();

        assertThat(roads)
                .extracting(RoadCode::value)
                .containsExactly("A-1", "A-8", "A-15", "AP-8", "AP-68", "BI-30", "GI-2632", "N-1", "N-622");
    }

    @Test
    void hasALowerCaseSlugForUrls() {
        assertThat(RoadCode.valueOf("AP-68").slug()).isEqualTo("ap-68");
    }
}
