package com.asierortiz.bidean;

import static org.assertj.core.api.Assertions.assertThat;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.web.servlet.assertj.MockMvcTester;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.ObjectMapper;
import tools.jackson.databind.SerializationFeature;
import tools.jackson.databind.json.JsonMapper;

/**
 * The API contract lives in {@code api/openapi.json}; the web client is generated from it. This test
 * fails when the API changes and the file was not regenerated, so the two cannot drift apart.
 * Regenerate with {@code make openapi} (runs this test with {@code -Dopenapi.update=true}).
 */
@SpringBootTest
@AutoConfigureMockMvc
@Import(TestcontainersConfiguration.class)
class OpenApiContractTests {

    static final Path CONTRACT = Path.of("..", "api", "openapi.json");

    static final ObjectMapper JSON =
            JsonMapper.builder().enable(SerializationFeature.INDENT_OUTPUT).build();

    @Autowired
    MockMvcTester mvc;

    @Test
    void theCommittedContractMatchesTheApi() throws IOException {
        String body = mvc.get().uri("/v3/api-docs").exchange().getResponse().getContentAsString(StandardCharsets.UTF_8);
        JsonNode generated = JSON.readTree(body);

        if (Boolean.getBoolean("openapi.update")) {
            Files.createDirectories(CONTRACT.getParent());
            Files.writeString(CONTRACT, JSON.writeValueAsString(generated) + "\n");
        }

        assertThat(CONTRACT)
                .as("api/openapi.json is out of date: run `make openapi` and commit the result")
                .exists();
        assertThat(generated).isEqualTo(JSON.readTree(Files.readString(CONTRACT)));
    }
}
