package com.asierortiz.bidean.alerts;

import java.net.URI;
import java.security.GeneralSecurityException;
import java.time.Clock;
import java.time.Duration;
import org.springframework.boot.http.client.ClientHttpRequestFactoryBuilder;
import org.springframework.boot.http.client.HttpClientSettings;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.MediaType;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

/** Sends one encrypted, signed message to a push service (RFC 8030). */
@Component
class PushSender {

    /** A notification older than this is no longer news; the push service may drop it. */
    static final Duration TIME_TO_LIVE = Duration.ofHours(1);

    private final RestClient http;
    private final VapidKeys vapid;
    private final Clock clock;

    PushSender(RestClient.Builder builder, VapidKeys vapid, Clock clock) {
        this.http = builder.requestFactory(ClientHttpRequestFactoryBuilder.jdk()
                        .build(HttpClientSettings.defaults()
                                .withTimeouts(Duration.ofSeconds(5), Duration.ofSeconds(10))))
                .build();
        this.vapid = vapid;
        this.clock = clock;
    }

    /** What the push service answered: 201 accepted, 404 or 410 gone for good, anything else a failure. */
    HttpStatusCode send(PushSubscription subscription, byte[] message) {
        try {
            byte[] body = WebPushCrypto.encrypt(
                    message,
                    WebPushCrypto.fromBase64url(subscription.p256dh()),
                    WebPushCrypto.fromBase64url(subscription.auth()));
            URI endpoint = URI.create(subscription.endpoint());
            return http.post()
                    .uri(endpoint)
                    .header("TTL", Long.toString(TIME_TO_LIVE.toSeconds()))
                    .header("Urgency", "high")
                    .header("Content-Encoding", "aes128gcm")
                    .header("Authorization", vapid.get().authorization(endpoint, clock.instant()))
                    .contentType(MediaType.APPLICATION_OCTET_STREAM)
                    .body(body)
                    .exchange((request, response) -> response.getStatusCode());
        } catch (GeneralSecurityException | IllegalArgumentException e) {
            // A subscription whose keys cannot be used will never work.
            return HttpStatusCode.valueOf(410);
        } catch (RestClientException e) {
            return HttpStatusCode.valueOf(503);
        }
    }
}
