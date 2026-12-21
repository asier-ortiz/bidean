package com.asierortiz.bidean.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.BDDMockito.given;
import static org.mockito.Mockito.verify;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;

import com.asierortiz.bidean.TestcontainersConfiguration;
import com.asierortiz.bidean.alerts.AlertStatistics;
import com.asierortiz.bidean.feeds.FeedHealth;
import com.asierortiz.bidean.history.HistoryAdministration;
import com.asierortiz.bidean.live.LiveStreams;
import java.time.Instant;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** The admin area behind Spring Security: login, session, CSRF, and what it shows. */
@ApplicationModuleTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@TestPropertySource(properties = {"bidean.admin.username=admin", "bidean.admin.password=test-only-secret"})
class AdminModuleTests {

    @MockitoBean
    FeedHealth feeds;

    @MockitoBean
    HistoryAdministration history;

    @MockitoBean
    LiveStreams live;

    @MockitoBean
    AlertStatistics alerts;

    @Autowired
    MockMvcTester mvc;

    @Autowired
    JdbcClient jdbc;

    @AfterEach
    void leaveNoEventWaiting() {
        jdbc.sql("DELETE FROM event_publication").update();
    }

    @Test
    void keepsTheStatusBehindTheLogin() {
        assertThat(mvc.get().uri("/api/v1/admin/status")).hasStatus(HttpStatus.UNAUTHORIZED);
        assertThat(login("wrong")).hasStatus(HttpStatus.UNAUTHORIZED);
    }

    @Test
    void showsTheStatusOnceLoggedIn() {
        given(feeds.all())
                .willReturn(List.of(new FeedHealth.State("DATEX_SITUATIONS", null, null, null, 0, false, false)));
        given(live.open()).willReturn(3);
        MockHttpSession session = session();

        assertThat(mvc.get().uri("/api/v1/admin/status").session(session))
                .hasStatusOk()
                .bodyJson()
                .satisfies(json -> {
                    // Outside an image, where the release's number is written as it is built.
                    json.assertThat().extractingPath("$.version").isEqualTo("dev");
                    json.assertThat().extractingPath("$.feeds[0].feed").isEqualTo("DATEX_SITUATIONS");
                    json.assertThat().extractingPath("$.liveStreams").isEqualTo(3);
                });
        assertThat(mvc.get().uri("/api/v1/admin/me").session(session))
                .bodyJson()
                .extractingPath("$.username")
                .isEqualTo("admin");
    }

    @Test
    void refusesChangesWithoutTheCsrfToken() {
        MockHttpSession session = session();
        String range = "{\"from\": \"2026-12-01\", \"to\": \"2026-12-02\"}";

        assertThat(mvc.post()
                        .uri("/api/v1/admin/history/imports")
                        .session(session)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(range))
                .hasStatus(HttpStatus.FORBIDDEN);
        assertThat(mvc.post()
                        .uri("/api/v1/admin/history/imports")
                        .session(session)
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(range))
                .hasStatus(HttpStatus.ACCEPTED);
        verify(history).importInBackground(LocalDate.of(2026, 12, 1), LocalDate.of(2026, 12, 2));
    }

    @Test
    void leavesThePublicApiOpenAndCookieFree() {
        // The feeds module is not loaded in this test, so the answer is a 404; what matters is that the
        // public API asks for no login and hands out no session or CSRF cookie.
        MvcTestResult result = mvc.get().uri("/api/v1/meta/freshness").exchange();

        assertThat(result.getResponse().getStatus()).isNotEqualTo(HttpStatus.UNAUTHORIZED.value());
        assertThat(result.getResponse().getHeader("Set-Cookie")).isNull();
    }

    @Test
    void tellsAMonitorThatAllIsUpToDateWithoutALogin() {
        given(feeds.overdue()).willReturn(List.of());
        // Waiting, and for less than a listener's second try takes.
        eventWaitingFor("9 minutes");

        assertThat(mvc.get().uri("/api/v1/meta/health"))
                .hasStatusOk()
                .hasHeader("Cache-Control", "no-store")
                .bodyJson()
                .isEqualTo("{\"ok\": true, \"problems\": []}");
    }

    @Test
    void tellsAMonitorWhichFeedsAreOverdue() {
        given(feeds.overdue())
                .willReturn(List.of(
                        new FeedHealth.State(
                                "DATEX_SITUATIONS", Instant.parse("2026-12-19T08:00:00Z"), null, null, 12, true, false),
                        new FeedHealth.State("OSM_TOWNS", null, null, null, 0, true, false)));

        assertThat(mvc.get().uri("/api/v1/meta/health"))
                .hasStatus(HttpStatus.SERVICE_UNAVAILABLE)
                .bodyJson()
                .isEqualTo("""
                        {"ok": false, "problems": [
                          "DATEX_SITUATIONS was last read at 2026-12-19T08:00:00Z",
                          "OSM_TOWNS has never been read"]}
                        """);
    }

    @Test
    void tellsAMonitorWhenTheLiveFeedsPublisherHasFallenSilent() {
        given(feeds.overdue())
                .willReturn(List.of(new FeedHealth.State(
                        "DATEX_SITUATIONS",
                        Instant.parse("2026-12-21T19:19:26Z"),
                        Instant.parse("2026-12-21T12:48:37Z"),
                        null,
                        0,
                        true,
                        true)));

        assertThat(mvc.get().uri("/api/v1/meta/health"))
                .hasStatus(HttpStatus.SERVICE_UNAVAILABLE)
                .bodyJson()
                .extractingPath("$.problems[0]")
                .isEqualTo("DATEX_SITUATIONS has published nothing new since 2026-12-21T12:48:37Z");
    }

    @Test
    void tellsAMonitorWhenEventsAreStuck() {
        given(feeds.overdue()).willReturn(List.of());
        eventWaitingFor("11 minutes");
        eventWaitingFor("40 minutes");

        assertThat(mvc.get().uri("/api/v1/meta/health"))
                .hasStatus(HttpStatus.SERVICE_UNAVAILABLE)
                .bodyJson()
                .extractingPath("$.problems[0]")
                .isEqualTo("2 module events have waited over ten minutes for their listener");
    }

    private void eventWaitingFor(String time) {
        jdbc.sql(
                        "INSERT INTO event_publication (id, listener_id, event_type, serialized_event, publication_date, status)"
                                + " VALUES (gen_random_uuid(), 'a listener', 'an event', '{}',"
                                + " now() - CAST(:time AS interval), 'FAILED')")
                .param("time", time)
                .update();
    }

    private MvcTestResult login(String password) {
        return mvc.post()
                .uri("/api/v1/admin/login")
                .with(csrf())
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .param("username", "admin")
                .param("password", password)
                .exchange();
    }

    private MockHttpSession session() {
        MvcTestResult result = login("test-only-secret");
        assertThat(result).hasStatus(HttpStatus.NO_CONTENT);
        return (MockHttpSession) result.getRequest().getSession(false);
    }
}
