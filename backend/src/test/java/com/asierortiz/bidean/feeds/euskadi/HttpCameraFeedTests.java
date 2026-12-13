package com.asierortiz.bidean.feeds.euskadi;

import static org.assertj.core.api.Assertions.assertThat;

import com.asierortiz.bidean.feeds.FeedPosition;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

class HttpCameraFeedTests {

    @ParameterizedTest
    @CsvSource({
        "https://www.trafikoa.eus/static/files/tr/camaras/102.jpg, https://apps.trafikoa.euskadi.eus/static/files/tr/camaras/102.jpg",
        "http://www.trafikoa.net/static/files/tr/camaras/804.jpg, https://apps.trafikoa.euskadi.eus/static/files/tr/camaras/804.jpg",
        "http://www.bizkaimove.com/camaras/cam1.jpg, http://www.bizkaimove.com/camaras/cam1.jpg",
        "https://www.trafikoa.eus/other/102.jpg, https://www.trafikoa.eus/other/102.jpg",
    })
    void pointsRetiredTrafficDepartmentHostsAtTheCurrentOne(String published, String expected) {
        assertThat(HttpCameraFeed.imageUrl(published)).hasToString(expected);
    }

    @Test
    void dropsImagesWithoutAHost() {
        assertThat(HttpCameraFeed.imageUrl("/imagenes/trafico/Easo/snap_c1.jpg"))
                .isNull();
        assertThat(HttpCameraFeed.imageUrl(null)).isNull();
    }

    @Test
    void tellsDegreesFromProjectedMetres() {
        assertThat(HttpCameraFeed.position("43.2627", "-2.9253"))
                .isEqualTo(new FeedPosition(-2.9253, 43.2627, FeedPosition.WGS84));
        assertThat(HttpCameraFeed.position("4794665.86", "503178.8"))
                .isEqualTo(new FeedPosition(503178.8, 4794665.86, FeedPosition.ETRS89_UTM_30N));
        assertThat(HttpCameraFeed.position("0", "0")).isNull();
        assertThat(HttpCameraFeed.position("n/a", "-2.9")).isNull();
    }
}
