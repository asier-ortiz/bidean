package com.asierortiz.bidean;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.security.test.web.servlet.request.SecurityMockMvcRequestPostProcessors.csrf;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import org.springframework.test.web.servlet.assertj.MvcTestResult;

/** What one address may ask of the API, and how often it may get the admin password wrong. */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
@TestPropertySource(
        properties = {
            "bidean.limits.requests-per-minute=5",
            "bidean.limits.login-failures=3",
            "bidean.admin.username=admin",
            "bidean.admin.password=test-only-secret"
        })
class RequestLimitTests {

    @Autowired
    MockMvcTester mvc;

    @Test
    void turnsAnAddressAwayOnceItHasAskedTooMuchInAMinute() {
        for (int i = 0; i < 5; i++) {
            assertThat(freshnessFrom("203.0.113.7")).hasStatusOk();
        }

        assertThat(freshnessFrom("203.0.113.7"))
                .hasStatus(HttpStatus.TOO_MANY_REQUESTS)
                .hasHeader("Retry-After", "60")
                .hasContentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
                .bodyJson()
                .extractingPath("$.title")
                .isEqualTo("Too many requests");
        // Everybody else is served as before.
        assertThat(freshnessFrom("203.0.113.8")).hasStatusOk();
    }

    @Test
    void countsTheAddressesOfOneIpv6SubscriberAsOneClient() {
        for (int i = 0; i < 5; i++) {
            assertThat(freshnessFrom("2001:db8:1:2::" + (i + 1))).hasStatusOk();
        }

        assertThat(freshnessFrom("2001:db8:1:2::99")).hasStatus(HttpStatus.TOO_MANY_REQUESTS);
        assertThat(freshnessFrom("2001:db8:1:3::1")).hasStatusOk();
    }

    @Test
    void neverCountsTheServersOwnNetwork() {
        // The page server asks for every page it renders, from an address of the internal network.
        for (int i = 0; i < 20; i++) {
            assertThat(freshnessFrom("172.18.0.5")).hasStatusOk();
        }
    }

    @Test
    void closesTheLoginToAnAddressThatKeepsGettingThePasswordWrong() {
        for (int i = 0; i < 3; i++) {
            assertThat(login("10.9.9.9", "a-guess-" + i)).hasStatus(HttpStatus.UNAUTHORIZED);
        }

        // Not even the right password now: the next guess is not checked at all.
        assertThat(login("10.9.9.9", "test-only-secret"))
                .hasStatus(HttpStatus.TOO_MANY_REQUESTS)
                .hasHeader("Retry-After", "900");
        assertThat(login("10.9.9.10", "test-only-secret")).hasStatus(HttpStatus.NO_CONTENT);
    }

    private MvcTestResult freshnessFrom(String address) {
        return mvc.get()
                .uri("/api/v1/meta/freshness")
                .with(request -> {
                    request.setRemoteAddr(address);
                    return request;
                })
                .exchange();
    }

    private MvcTestResult login(String address, String password) {
        return mvc.post()
                .uri("/api/v1/admin/login")
                .with(csrf())
                .with(request -> {
                    request.setRemoteAddr(address);
                    return request;
                })
                .contentType(MediaType.APPLICATION_FORM_URLENCODED)
                .param("username", "admin")
                .param("password", password)
                .exchange();
    }
}
