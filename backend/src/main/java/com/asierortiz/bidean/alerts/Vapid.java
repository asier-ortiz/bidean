package com.asierortiz.bidean.alerts;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.Signature;
import java.security.interfaces.ECPrivateKey;
import java.time.Duration;
import java.time.Instant;

/**
 * Voluntary Application Server Identification (RFC 8292): every request to a push service carries a
 * JWT signed with the server's P-256 key, whose public half browsers were given when subscribing, so
 * only this server can push to its subscriptions.
 *
 * @param publicKey uncompressed P-256 public key, as given to browsers
 * @param subject a contact for the push service's operators, a {@code mailto:} or {@code https:} URL
 */
record Vapid(byte[] publicKey, ECPrivateKey privateKey, String subject) {

    /** Push services accept tokens valid for up to a day; twelve hours leaves room for clock drift. */
    static final Duration TOKEN_LIFETIME = Duration.ofHours(12);

    /** The {@code Authorization} header for a request to {@code endpoint}. */
    String authorization(URI endpoint, Instant now) throws GeneralSecurityException {
        String audience = endpoint.getScheme() + "://" + endpoint.getRawAuthority();
        String header = encode("{\"typ\":\"JWT\",\"alg\":\"ES256\"}");
        String claims = encode("{\"aud\":\"%s\",\"exp\":%d,\"sub\":\"%s\"}"
                .formatted(audience, now.plus(TOKEN_LIFETIME).getEpochSecond(), subject));
        Signature signer = Signature.getInstance("SHA256withECDSAinP1363Format");
        signer.initSign(privateKey);
        signer.update((header + "." + claims).getBytes(StandardCharsets.US_ASCII));
        String token = header + "." + claims + "." + WebPushCrypto.base64url(signer.sign());
        return "vapid t=" + token + ", k=" + WebPushCrypto.base64url(publicKey);
    }

    private static String encode(String json) {
        return WebPushCrypto.base64url(json.getBytes(StandardCharsets.UTF_8));
    }
}
