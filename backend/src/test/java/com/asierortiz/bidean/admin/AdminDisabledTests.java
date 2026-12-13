package com.asierortiz.bidean.admin;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;

import com.asierortiz.bidean.TestcontainersConfiguration;
import com.asierortiz.bidean.alerts.AlertStatistics;
import com.asierortiz.bidean.feeds.FeedHealth;
import com.asierortiz.bidean.history.HistoryAdministration;
import com.asierortiz.bidean.live.LiveStreams;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.modulith.test.ApplicationModuleTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.assertj.MockMvcTester;

/** Without a configured password nobody can log in: the area is closed, not open with a default. */
@ApplicationModuleTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class AdminDisabledTests {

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

    @Test
    void acceptsNoLoginWithoutAConfiguredPassword() {
        assertThat(mvc.post()
                        .uri("/api/v1/admin/login")
                        .with(csrf())
                        .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                        .param("username", "admin")
                        .param("password", "admin"))
                .hasStatus(HttpStatus.UNAUTHORIZED);
    }
}
