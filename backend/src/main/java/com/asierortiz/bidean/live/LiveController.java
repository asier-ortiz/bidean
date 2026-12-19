package com.asierortiz.bidean.live;

import com.asierortiz.bidean.shared.ClientAddress;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.time.Duration;
import java.util.UUID;
import java.util.regex.Pattern;
import org.jspecify.annotations.Nullable;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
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

    /** What a page may call its stream: too long to guess, and nothing that needs escaping in a path. */
    private static final Pattern STREAM_NAME = Pattern.compile("[A-Za-z0-9_-]{16,64}");

    private final LiveBroadcaster broadcaster;

    LiveController(LiveBroadcaster broadcaster) {
        this.broadcaster = broadcaster;
    }

    @GetMapping(path = "/live", version = "v1", produces = MediaType.TEXT_EVENT_STREAM_VALUE)
    @Operation(
            summary = "Incident changes as they happen",
            description = "A server-sent event stream. Each event is named after its message kind "
                    + "(incident-opened, incident-updated, incident-cleared, publication) and carries the "
                    + "message as JSON. A comment is sent every 25 seconds to keep the connection open. "
                    + "A page that names its stream can end it at once with POST /live/{stream}/close; "
                    + "the server otherwise learns that a stream was closed only when a write to it fails.")
    @ApiResponse(
            responseCode = "200",
            content =
                    @Content(
                            mediaType = MediaType.TEXT_EVENT_STREAM_VALUE,
                            schema = @Schema(implementation = LiveMessage.class)))
    SseEmitter live(
            @RequestParam(required = false)
                    @Parameter(
                            description = "A name for this stream, chosen by the page: 16 to 64 letters, digits, "
                                    + "hyphens or underscores, random and used for nothing else. Connecting "
                                    + "again under the same name replaces the earlier stream.")
                    @Nullable String stream,
            HttpServletRequest request)
            throws IOException {
        String name = stream == null ? UUID.randomUUID().toString() : named(stream);
        String client = ClientAddress.counted(request.getRemoteAddr()).orElse(null);
        if (client != null && broadcaster.atItsLimit(client, name)) {
            ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                    HttpStatus.TOO_MANY_REQUESTS, "Too many live streams are open from this address");
            problem.setTitle("Too many live streams");
            throw new ErrorResponseException(HttpStatus.TOO_MANY_REQUESTS, problem, null);
        }
        SseEmitter emitter = new SseEmitter(STREAM_LIFETIME.toMillis());
        SseSubscriber subscriber = new SseSubscriber(emitter, client);
        if (!broadcaster.subscribe(name, subscriber)) {
            ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                    HttpStatus.SERVICE_UNAVAILABLE, "Too many live streams are open; try again later");
            problem.setTitle("Live stream unavailable");
            throw new ErrorResponseException(HttpStatus.SERVICE_UNAVAILABLE, problem, null);
        }
        emitter.onCompletion(() -> broadcaster.unsubscribe(name, subscriber));
        emitter.onTimeout(() -> broadcaster.unsubscribe(name, subscriber));
        emitter.onError(error -> broadcaster.unsubscribe(name, subscriber));
        emitter.send(
                SseEmitter.event().reconnectTime(RECONNECT_AFTER.toMillis()).comment("connected"));
        return emitter;
    }

    @PostMapping(path = "/live/{stream}/close", version = "v1")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(
            summary = "End a live stream at once",
            description = "For the page that opened the stream, when it closes it: a hidden or closed tab. "
                    + "A POST with no body, so that navigator.sendBeacon() can send it while the page goes "
                    + "away. The answer is the same whether or not a stream had that name.")
    void closeLive(@PathVariable @Parameter(description = "The name the stream was opened with") String stream) {
        broadcaster.close(stream);
    }

    private static String named(String stream) {
        if (!STREAM_NAME.matcher(stream).matches()) {
            ProblemDetail problem = ProblemDetail.forStatusAndDetail(
                    HttpStatus.BAD_REQUEST, "A stream's name is 16 to 64 letters, digits, hyphens or underscores");
            problem.setTitle("Invalid stream name");
            throw new ErrorResponseException(HttpStatus.BAD_REQUEST, problem, null);
        }
        return stream;
    }

    private record SseSubscriber(
            SseEmitter emitter, @Nullable String client) implements LiveBroadcaster.Subscriber {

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
