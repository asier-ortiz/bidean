package com.asierortiz.bidean.history;

import com.asierortiz.bidean.shared.RoadCode;
import java.io.BufferedReader;
import java.io.IOException;
import java.io.InputStreamReader;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * The official kilometre posts, from the IGN's transport networks (posts supplied by the DGT), shipped
 * with the application as a small CSV: the CNIG serves them only by hand, province by province, and
 * they change little from one yearly edition to the next. Loaded into the database at startup, for
 * the kilometre index's rebuild to take in.
 */
@Component
class OfficialKilometrePoints {

    private static final Logger log = LoggerFactory.getLogger(OfficialKilometrePoints.class);

    static final String RESOURCE = "kilometres/ign-kilometre-posts.csv";

    record Post(RoadCode road, int km, double longitude, double latitude) {}

    private final JdbcClient jdbc;

    OfficialKilometrePoints(JdbcClient jdbc) {
        this.jdbc = jdbc;
    }

    /** Replaces the posts in the database with the ones the application ships. */
    @Transactional
    int replace() {
        List<Post> posts = read();
        jdbc.sql("DELETE FROM official_kilometre_point").update();
        for (Post post : posts) {
            jdbc.sql("""
                            INSERT INTO official_kilometre_point (road, km, location)
                            VALUES (:road, :km, ST_SetSRID(ST_MakePoint(:x, :y), 4326))
                            """)
                    .param("road", post.road().value())
                    .param("km", post.km())
                    .param("x", post.longitude())
                    .param("y", post.latitude())
                    .update();
        }
        log.info("Official kilometre posts loaded: {}", posts.size());
        return posts.size();
    }

    /** The shipped posts; comment lines start with {@code #}, and a header names the columns. */
    static List<Post> read() {
        ClassPathResource resource = new ClassPathResource(RESOURCE);
        if (!resource.exists()) {
            return List.of();
        }
        List<Post> posts = new ArrayList<>();
        try (BufferedReader lines =
                new BufferedReader(new InputStreamReader(resource.getInputStream(), StandardCharsets.UTF_8))) {
            String line;
            while ((line = lines.readLine()) != null) {
                if (line.isBlank() || line.startsWith("#") || line.startsWith("road,")) {
                    continue;
                }
                String[] fields = line.split(",");
                RoadCode.parse(fields[0])
                        .ifPresent(road -> posts.add(new Post(
                                road,
                                Integer.parseInt(fields[1]),
                                Double.parseDouble(fields[2]),
                                Double.parseDouble(fields[3]))));
            }
        } catch (IOException e) {
            throw new UncheckedIOException(e);
        }
        return posts;
    }
}
