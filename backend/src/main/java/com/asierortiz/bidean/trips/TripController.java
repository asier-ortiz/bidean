package com.asierortiz.bidean.trips;

import com.asierortiz.bidean.feeds.FeedUnavailableException;
import com.asierortiz.bidean.trips.TripLimits.EngineBusyException;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.time.Duration;
import org.springframework.http.CacheControl;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/{version}/trips")
@Tag(name = "Trips", description = "The roads a drive between two places goes along")
class TripController {

    /** A drive changes when the map does, once a month: an hour in the browser's cache costs nothing. */
    private static final CacheControl FOR_AN_HOUR =
            CacheControl.maxAge(Duration.ofHours(1)).cachePublic();

    /** When to ask again of an engine that is busy or does not answer: it is one or the other for seconds. */
    static final Duration ASK_AGAIN_AFTER = Duration.ofSeconds(10);

    private final TripPlaces places;
    private final Trips trips;
    private final TripLimits limits;

    TripController(TripPlaces places, Trips trips, TripLimits limits) {
        this.places = places;
        this.trips = trips;
        this.limits = limits;
    }

    @GetMapping(version = "v1")
    @Operation(
            summary = "The roads of a drive between two places",
            description = "By car, as Bidean's own routing engine works it out on OpenStreetMap's roads: the roads "
                    + "Bidean knows that the drive goes along, each with the kilometre points at which it joins and "
                    + "leaves the road and the way it is driven, and another way of making the drive when there is "
                    + "one along other roads. Places are given by their slugs, never as coordinates. An address may "
                    + "ask for 30 drives in ten minutes; past that the answer is 429. While the engine is busy or "
                    + "does not answer it is 503.")
    ResponseEntity<Trip> trip(
            @RequestParam @Parameter(description = "The slug of the place the drive starts at, e.g. vitoria-gasteiz")
                    String from,
            @RequestParam @Parameter(description = "The slug of the place it ends at, e.g. amurrio") String to,
            @RequestParam(defaultValue = "false") @Parameter(description = "Keeps the drive off the toll roads")
                    boolean avoidTolls,
            HttpServletRequest request) {
        if (!limits.allows(request.getRemoteAddr())) {
            trips.countRefused();
            ErrorResponseException tooMany = problem(
                    HttpStatus.TOO_MANY_REQUESTS,
                    "Too many requests",
                    "Too many drives asked for from this address; try later");
            tooMany.getHeaders()
                    .set(HttpHeaders.RETRY_AFTER, Long.toString(limits.window().toSeconds()));
            throw tooMany;
        }
        Place start = places.find(from).orElseThrow(() -> PlaceController.notFound(from));
        Place end = places.find(to).orElseThrow(() -> PlaceController.notFound(to));
        if (start.slug().equals(end.slug())) {
            throw problem(HttpStatus.BAD_REQUEST, "Not a drive", "A drive needs two different places");
        }
        try {
            return ResponseEntity.ok().cacheControl(FOR_AN_HOUR).body(trips.between(start, end, avoidTolls));
        } catch (EngineBusyException | FeedUnavailableException e) {
            ErrorResponseException unavailable = problem(
                    HttpStatus.SERVICE_UNAVAILABLE,
                    "Routes unavailable",
                    "The drive cannot be worked out right now; try again in a moment");
            unavailable.getHeaders().set(HttpHeaders.RETRY_AFTER, Long.toString(ASK_AGAIN_AFTER.toSeconds()));
            throw unavailable;
        }
    }

    private static ErrorResponseException problem(HttpStatus status, String title, String detail) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setTitle(title);
        return new ErrorResponseException(status, problem, null);
    }
}
