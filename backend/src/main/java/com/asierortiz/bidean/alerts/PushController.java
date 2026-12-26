package com.asierortiz.bidean.alerts;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.net.URI;
import java.util.List;
import java.util.UUID;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/{version}/push")
@Tag(name = "Alerts", description = "Anonymous Web Push subscriptions for the roads a visitor follows")
class PushController {

    /** The management token travels in a header, never in the URL, so it stays out of logs. */
    static final String TOKEN_HEADER = "X-Subscription-Token";

    private final PushSubscriptions subscriptions;
    private final VapidKeys vapid;
    private final PushProperties properties;
    private final AlertDispatcher dispatcher;
    private final ClientRateLimit rateLimit;

    PushController(
            PushSubscriptions subscriptions,
            VapidKeys vapid,
            PushProperties properties,
            AlertDispatcher dispatcher,
            ClientRateLimit rateLimit) {
        this.subscriptions = subscriptions;
        this.vapid = vapid;
        this.properties = properties;
        this.dispatcher = dispatcher;
        this.rateLimit = rateLimit;
    }

    @GetMapping(path = "/key", version = "v1")
    @Operation(summary = "The server's VAPID public key, for PushManager.subscribe()")
    ServerKey key() {
        return new ServerKey(WebPushCrypto.base64url(vapid.get().publicKey()));
    }

    @PostMapping(path = "/subscriptions", version = "v1")
    @ResponseStatus(HttpStatus.CREATED)
    @Operation(
            summary = "Subscribe a browser",
            description = "Stores the browser's push subscription and its alerts, replacing any for the same endpoint. "
                    + "The token in the answer is the only way to change or remove it later: it is not shown again.")
    Subscribed subscribe(@Valid @RequestBody NewSubscription request, HttpServletRequest http) {
        limit(http);
        URI endpoint = endpoint(request.endpoint());
        if (!properties.allows(endpoint)) {
            throw problem(
                    HttpStatus.BAD_REQUEST,
                    "Unknown push service",
                    "Push endpoints must belong to a known push service");
        }
        try {
            WebPushCrypto.decodePublicKey(
                    WebPushCrypto.fromBase64url(request.keys().p256dh()));
            if (WebPushCrypto.fromBase64url(request.keys().auth()).length != 16) {
                throw new IllegalArgumentException("auth must be 16 bytes");
            }
        } catch (java.security.GeneralSecurityException | IllegalArgumentException e) {
            throw problem(
                    HttpStatus.BAD_REQUEST,
                    "Invalid subscription keys",
                    "p256dh must be a P-256 key and auth 16 bytes");
        }
        var created = subscriptions.save(
                endpoint.toString(), request.keys().p256dh(), request.keys().auth(), request.lang(), request.alerts());
        return new Subscribed(created.id(), created.token());
    }

    @PutMapping(path = "/subscriptions/{id}", version = "v1")
    @Operation(summary = "Replace a subscription's alerts")
    ResponseEntity<Void> update(
            @PathVariable UUID id,
            @RequestHeader(TOKEN_HEADER) @Parameter(description = "The token given when subscribing") String token,
            @Valid @RequestBody SubscriptionUpdate request) {
        if (!subscriptions.update(id, token, request.lang(), request.alerts())) {
            throw notFound();
        }
        return ResponseEntity.noContent().build();
    }

    @DeleteMapping(path = "/subscriptions/{id}", version = "v1")
    @Operation(summary = "Unsubscribe")
    ResponseEntity<Void> unsubscribe(@PathVariable UUID id, @RequestHeader(TOKEN_HEADER) String token) {
        if (!subscriptions.delete(id, token)) {
            throw notFound();
        }
        return ResponseEntity.noContent().build();
    }

    @PostMapping(path = "/subscriptions/{id}/test", version = "v1")
    @Operation(summary = "Send a test notification now")
    ResponseEntity<Void> test(
            @PathVariable UUID id, @RequestHeader(TOKEN_HEADER) String token, HttpServletRequest http) {
        limit(http);
        PushSubscription subscription = subscriptions.find(id, token).orElseThrow(PushController::notFound);
        if (!dispatcher.test(subscription)) {
            throw problem(
                    HttpStatus.BAD_GATEWAY,
                    "Push service refused",
                    "The browser's push service did not accept the notification");
        }
        return ResponseEntity.noContent().build();
    }

    private void limit(HttpServletRequest request) {
        if (!rateLimit.tryAcquire(request.getRemoteAddr())) {
            ErrorResponseException tooMany = problem(
                    HttpStatus.TOO_MANY_REQUESTS,
                    "Too many requests",
                    "Too many subscriptions from this address; try later");
            tooMany.getHeaders().set("Retry-After", Long.toString(ClientRateLimit.WINDOW.toSeconds()));
            throw tooMany;
        }
    }

    private static URI endpoint(String raw) {
        try {
            return URI.create(raw.strip());
        } catch (IllegalArgumentException e) {
            throw problem(HttpStatus.BAD_REQUEST, "Invalid endpoint", "The endpoint is not a URL");
        }
    }

    /** Wrong id and wrong token look the same: a token is not something to probe for. */
    private static ErrorResponseException notFound() {
        return problem(HttpStatus.NOT_FOUND, "Subscription not found", "No subscription with that id and token");
    }

    private static ErrorResponseException problem(HttpStatus status, String title, String detail) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setTitle(title);
        return new ErrorResponseException(status, problem, null);
    }

    record ServerKey(String publicKey) {}

    /**
     * Alerts one browser may hold: its followed roads go eight to an alert, forty roads at most, and
     * as many alerts again for the hours of the way back, in which the same roads are watched.
     */
    static final int MAX_ALERTS = 10;

    record Keys(
            @NotBlank @Size(max = 200) String p256dh,
            @NotBlank @Size(max = 100) String auth) {}

    /** @param endpoint the push service URL from the browser's PushSubscription */
    record NewSubscription(
            @NotBlank @Size(max = 1000) String endpoint,
            @NotNull @Valid Keys keys,
            @NotNull @Pattern(regexp = "es|eu|en") String lang,
            @NotNull @Size(max = MAX_ALERTS) List<@Valid Alert> alerts) {}

    record SubscriptionUpdate(
            @NotNull @Pattern(regexp = "es|eu|en") String lang,
            @NotNull @Size(max = MAX_ALERTS) List<@Valid Alert> alerts) {}

    /** @param token manages the subscription; shown only here */
    record Subscribed(UUID id, String token) {}
}
