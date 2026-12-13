package com.asierortiz.bidean.roads;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.BDDMockito.given;

import com.asierortiz.bidean.TestcontainersConfiguration;
import com.asierortiz.bidean.cameras.CamerasByRoad;
import com.asierortiz.bidean.cameras.RoadCameras;
import com.asierortiz.bidean.history.HistoryByRoad;
import com.asierortiz.bidean.history.RoadHistorySummary;
import com.asierortiz.bidean.incidents.IncidentsByRoad;
import com.asierortiz.bidean.incidents.RoadIncidents;
import com.asierortiz.bidean.shared.RoadCode;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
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

    @Autowired
    MockMvcTester mvc;

    @BeforeEach
    void someRoads() {
        given(incidents.summarize())
                .willReturn(List.of(
                        new RoadIncidents(RoadCode.valueOf("AP-68"), 2, 1, 13.0, 30.4),
                        new RoadIncidents(RoadCode.valueOf("A-15"), 0, 0, 139.9, 159.0),
                        new RoadIncidents(RoadCode.valueOf("GI-2132"), 1, 0, null, null)));
        given(cameras.summarize())
                .willReturn(List.of(
                        new RoadCameras(RoadCode.valueOf("AP-68"), 20, 0.0, 74.0),
                        new RoadCameras(RoadCode.valueOf("A-8"), 87, 0.0, 139.0)));
        given(history.summarize())
                .willReturn(List.of(
                        new RoadHistorySummary(RoadCode.valueOf("AP-68"), 1250, 0.0, 76.0),
                        new RoadHistorySummary(RoadCode.valueOf("BI-3513"), 3, null, null)));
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
    void mergesWhatIncidentsAndCamerasKnowAboutARoad() {
        assertThat(mvc.get().uri("/api/v1/roads/ap68")).hasStatusOk().bodyJson().isEqualTo("""
                        {"code": "AP-68", "slug": "ap-68", "kmFrom": 0.0, "kmTo": 76.0,
                         "activeIncidents": 2, "upcomingIncidents": 1, "cameras": 20, "pastIncidents": 1250}
                        """);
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
