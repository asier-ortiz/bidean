package com.asierortiz.bidean.live;

import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import java.io.IOException;
import java.time.Duration;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequestMapping("/api/{version}")
@Tag(name = "Live", description = "Incident changes as server-sent events")
class LiveController {

    /** Streams end after this and the browser opens a new one, which keeps stale connections short-lived. */
    static final Duration STREAM_LIFETIME = Duration.ofMinutes(30);

    /** How long the browser waits before reconnecting a dropped stream. */
    static final Duration RECONNECT_AFTER = Duration.ofSeconds(5);

    private final LiveBroadcaster broadcaster;

    LiveController(LiveBroadcaster broadcaster) {
        this.broadcaster = broadcaster;
    }

    @GetMapping(path = "/live", version = "v1", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    @Operation(
            summary = "Incident changes as they happen",
            description = "A server-sent event stream. Each event is named after its message kind "
                    + "(incident-opened, incident-updated, incident-cleared, publication) and carries the "
                    + "message as JSON. A comment is sent every 25 seconds to keep the connection open.")
    @ApiResponse(
            responseCode = "200",
            content =
                    @Content(
                            mediaType = MediaType.TEXT_EVENT_STREAM_VALUE,
                            schema = @Schema(implementation = LiveMessage.class)))
    SseEmitter live() throws IOException {
        SseEmitter emitter = new SseEmitter(STREAM_LIFETIME.toMillis());
        SseSubscriber subscriber = new SseSubscriber(emitter);
        if (!broadcaster.subscribe(subscriber)) {
            ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                    HttpStatus.SERVICE_UNAVAILABLE, "Too many live streams are open; try again later");
            problem.setTitle("Live stream unavailable");
            throw new ErrorResponseException(HttpStatus.SERVICE_UNAVAILABLE, problem, null);
        }
        emitter.onCompletion(() -> broadcaster.unsubscribe(subscriber));
        emitter.onTimeout(() -> broadcaster.unsubscribe(subscriber));
        emitter.onError(error -> broadcaster.unsubscribe(subscriber));
        emitter.send(
                SseEmitter.event().reconnectTime(RECONNECT_AFTER.toMillis()).comment("connected"));
        return emitter;
    }

    private record SseSubscriber(SseEmitter emitter) implements LiveBroadcaster.Subscriber {

        @Override
        public void send(long id, LiveMessage message) throws IOException {
            emitter.send(SseEmitter.event()
                    .id(Long.toString(id))
                    .name(message.kind())
                    .data(message, MediaType.APPLICATION_JSON));
        }

        @Override
        public void heartbeat() throws IOException {
            emitter.send(SseEmitter.event().comment("heartbeat"));
        }

        @Override
        public void close() {
            emitter.complete();
        }
    }
}
