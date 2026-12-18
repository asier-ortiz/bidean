package com.asierortiz.bidean.feeds.euskalmet;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.PrivateKey;
import java.security.Signature;
import java.security.spec.PKCS8EncodedKeySpec;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.Map;
import org.jspecify.annotations.Nullable;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import tools.jackson.databind.json.JsonMapper;

/**
 * The token each request to Euskalmet carries: a JWT signed with the private key the service issued
 * (RS256), as its guide asks. It says who calls by the fingerprint of the public key, or by the
 * e-mail the key was asked for with; the fingerprint is enough, and then no address leaves here.
 *
 * <p>The key is read from a file kept outside the repository, when the first token is needed. With
 * the JDK alone, as the push notifications' signing: a token is two pieces of JSON and a signature.
 */
@Component
class EuskalmetToken {

    /** The service's own fixed values: whom the token is for (Euskalmet, of the initiatives the keys open)... */
    static final String AUDIENCE = "met01.apikey";

    /** ...and who issued the key: the application of Open Data Euskadi that hands them out, not the caller. */
    static final String ISSUER = "od00";

    static final String VERSION = "1.0.0";
    /** A token is good for an hour, and a new one is made a few minutes before it stops being. */
    static final Duration LIFETIME = Duration.ofHours(1);

    static final Duration MARGIN = Duration.ofMinutes(5);

    private static final Base64.Encoder URL = Base64.getUrlEncoder().withoutPadding();
    /** What comes before an RSA key written the older way (PKCS #1) to make it the one the JDK reads (PKCS #8). */
    private static final byte[] RSA_ALGORITHM = {
        0x30, 0x0d, 0x06, 0x09, 0x2a, (byte) 0x86, 0x48, (byte) 0x86, (byte) 0xf7, 0x0d, 0x01, 0x01, 0x01, 0x05, 0x00
    };

    private final String keyFile;
    private final String loginId;
    private final String email;
    private final String issuer;
    private final Clock clock;
    private final JsonMapper json = new JsonMapper();

    private @Nullable PrivateKey key;
    private @Nullable String token;
    private Instant goodUntil = Instant.EPOCH;

    EuskalmetToken(
            @Value("${bidean.feeds.euskalmet.private-key-file:}") String keyFile,
            @Value("${bidean.feeds.euskalmet.login-id:}") String loginId,
            @Value("${bidean.feeds.euskalmet.email:}") String email,
            @Value("${bidean.feeds.euskalmet.issuer:" + ISSUER + "}") String issuer,
            Clock clock) {
        this.keyFile = keyFile.strip();
        this.loginId = loginId.strip();
        this.email = email.strip();
        this.issuer = issuer;
        this.clock = clock;
    }

    /** Whether a key and its owner have been given: without both there is no token to make. */
    boolean configured() {
        return !keyFile.isEmpty() && (!loginId.isEmpty() || !email.isEmpty());
    }

    /** The value of the {@code Authorization} header: {@code Bearer} and a token that is still good. */
    synchronized String bearer() {
        Instant now = clock.instant();
        if (token == null || !now.isBefore(goodUntil.minus(MARGIN))) {
            token = sign(now);
            goodUntil = now.plus(LIFETIME);
        }
        return "Bearer " + token;
    }

    private String sign(Instant now) {
        Map<String, Object> header = new LinkedHashMap<>();
        header.put("alg", "RS256");
        header.put("typ", "JWT");
        Map<String, Object> claims = new LinkedHashMap<>();
        claims.put("aud", AUDIENCE);
        claims.put("iss", issuer);
        claims.put("exp", now.plus(LIFETIME).getEpochSecond());
        claims.put("version", VERSION);
        claims.put("iat", now.getEpochSecond());
        // One of the two tells the owner: the fingerprint when there is one, so that no address travels.
        if (!loginId.isEmpty()) {
            claims.put("loginId", loginId);
        } else {
            claims.put("email", email);
        }
        String signed = encode(json.writeValueAsBytes(header)) + "." + encode(json.writeValueAsBytes(claims));
        try {
            Signature signature = Signature.getInstance("SHA256withRSA");
            signature.initSign(key());
            signature.update(signed.getBytes(StandardCharsets.US_ASCII));
            return signed + "." + encode(signature.sign());
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("The Euskalmet token could not be signed", e);
        }
    }

    private PrivateKey key() {
        if (key == null) {
            key = read(Path.of(keyFile));
        }
        return key;
    }

    /** Reads an RSA private key from a PEM file, written either way: {@code PRIVATE KEY} or {@code RSA PRIVATE KEY}. */
    static PrivateKey read(Path file) {
        String pem;
        try {
            pem = Files.readString(file, StandardCharsets.US_ASCII);
        } catch (IOException e) {
            throw new UncheckedIOException("The Euskalmet private key cannot be read from " + file, e);
        }
        boolean older = pem.contains("BEGIN RSA PRIVATE KEY");
        byte[] der = Base64.getMimeDecoder()
                .decode(pem.replaceAll("-----(BEGIN|END)[A-Z ]*PRIVATE KEY-----", "")
                        .strip());
        try {
            return KeyFactory.getInstance("RSA").generatePrivate(new PKCS8EncodedKeySpec(older ? wrapped(der) : der));
        } catch (GeneralSecurityException | IllegalArgumentException e) {
            // Never the key itself, nor what the file holds: only that it could not be read.
            throw new IllegalStateException("The file " + file + " does not hold an RSA private key", e);
        }
    }

    /** A PKCS #1 key as PKCS #8: a version, the algorithm and the key as it came. */
    private static byte[] wrapped(byte[] pkcs1) {
        byte[] octets = der(0x04, pkcs1);
        byte[] version = {0x02, 0x01, 0x00};
        byte[] body = new byte[version.length + RSA_ALGORITHM.length + octets.length];
        System.arraycopy(version, 0, body, 0, version.length);
        System.arraycopy(RSA_ALGORITHM, 0, body, version.length, RSA_ALGORITHM.length);
        System.arraycopy(octets, 0, body, version.length + RSA_ALGORITHM.length, octets.length);
        return der(0x30, body);
    }

    /** A value in DER: its tag, its length and itself. */
    private static byte[] der(int tag, byte[] value) {
        int length = value.length;
        byte[] header;
        if (length < 0x80) {
            header = new byte[] {(byte) tag, (byte) length};
        } else if (length < 0x100) {
            header = new byte[] {(byte) tag, (byte) 0x81, (byte) length};
        } else {
            header = new byte[] {(byte) tag, (byte) 0x82, (byte) (length >> 8), (byte) length};
        }
        byte[] out = new byte[header.length + length];
        System.arraycopy(header, 0, out, 0, header.length);
        System.arraycopy(value, 0, out, header.length, length);
        return out;
    }

    private static String encode(byte[] bytes) {
        return URL.encodeToString(bytes);
    }
}
