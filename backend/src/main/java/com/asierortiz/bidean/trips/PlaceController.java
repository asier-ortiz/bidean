package com.asierortiz.bidean.trips;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.time.Duration;
import java.util.List;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/{version}/places")
@Tag(
        name = "Places",
        description = "The cities, towns, villages and hamlets a drive may start or end at, their districts, and "
                + "the airports, hospitals, campuses and industrial estates")
class PlaceController {

    /** They change with the monthly import, and hardly then: an hour in a cache costs nothing. */
    private static final CacheControl FOR_AN_HOUR =
            CacheControl.maxAge(Duration.ofHours(1)).cachePublic();

    /** As many as a list under a search box shows. */
    static final int MOST_FOUND = 8;

    /** Longer than any name: what is typed beyond it finds nothing. */
    static final int LONGEST_SEARCH = 60;

    private final TripPlaces places;

    PlaceController(TripPlaces places) {
        this.places = places;
    }

    @GetMapping(version = "v1")
    @Operation(
            summary = "The places a name may mean",
            description = "Those with a word that starts with what was typed, whatever its case and accents: the "
                    + "ones called just that first, then the cities, towns and villages, the districts of them, "
                    + "what is driven to and not lived in, and the hamlets. By any name a place has; then those "
                    + "with a word for each one typed; and last, for four letters or more, those with them past "
                    + "the start of a word. Each comes with its municipality, which tells apart two places of "
                    + "one name. Eight at the most; none for fewer than two letters.")
    ResponseEntity<List<Place>> places(
            @RequestParam @Parameter(description = "What was typed of a place's name, e.g. amur") String q) {
        List<Place> found = q.length() > LONGEST_SEARCH ? List.of() : places.search(q, MOST_FOUND);
        return ResponseEntity.ok().cacheControl(FOR_AN_HOUR).body(found);
    }

    @GetMapping(path = "/{slug}", version = "v1")
    @Operation(summary = "One place", description = "By the slug a search gave it.")
    ResponseEntity<Place> place(
            @PathVariable @Parameter(description = "The place's slug, e.g. amurrio, or ibarra-orozko") String slug) {
        Place place = places.find(slug).orElseThrow(() -> notFound(slug));
        return ResponseEntity.ok().cacheControl(FOR_AN_HOUR).body(place);
    }

    static ErrorResponseException notFound(String slug) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.NOT_FOUND, "No place goes by " + slug);
        problem.setTitle("Place not found");
        return new ErrorResponseException(HttpStatus.NOT_FOUND, problem, null);
    }
}
