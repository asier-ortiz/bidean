package com.asierortiz.bidean.feeds.euskalmet;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.Signature;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Arrays;
import java.util.Base64;
import java.util.concurrent.atomic.AtomicReference;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class EuskalmetTokenTests {

    static final Instant NOW = Instant.parse("2026-12-18T12:00:00Z");

    static KeyPair pair;

    @TempDir
    Path directory;

    @BeforeAll
    static void makeAKey() throws Exception {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("RSA");
        generator.initialize(2048);
        pair = generator.generateKeyPair();
    }

    @Test
    void signsATokenWithTheClaimsTheServiceAsksFor() throws Exception {
        EuskalmetToken token =
                new EuskalmetToken(pkcs8().toString(), "0xfingerprint", "", "Bidean", Clock.fixed(NOW, ZoneOffset.UTC));

        String bearer = token.bearer();

        assertThat(bearer).startsWith("Bearer ");
        String[] parts = bearer.substring("Bearer ".length()).split("\\.");
        assertThat(parts).hasSize(3);
        assertThat(decoded(parts[0])).isEqualTo("{\"alg\":\"RS256\",\"typ\":\"JWT\"}");
        // The owner by the key's fingerprint: no address travels.
        assertThat(decoded(parts[1]))
                .isEqualTo("{\"aud\":\"met01.apikey\",\"iss\":\"Bidean\",\"exp\":"
                        + NOW.plusSeconds(3600).getEpochSecond() + ",\"version\":\"1.0.0\",\"iat\":"
                        + NOW.getEpochSecond() + ",\"loginId\":\"0xfingerprint\"}");
        Signature signature = Signature.getInstance("SHA256withRSA");
        signature.initVerify(pair.getPublic());
        signature.update((parts[0] + "." + parts[1]).getBytes(StandardCharsets.US_ASCII));
        assertThat(signature.verify(Base64.getUrlDecoder().decode(parts[2]))).isTrue();
    }

    @Test
    void saysWhoCallsByTheirAddressWhenNoFingerprintIsGiven() throws Exception {
        EuskalmetToken token = new EuskalmetToken(
                pkcs8().toString(), "", "someone@example.org", "Bidean", Clock.fixed(NOW, ZoneOffset.UTC));

        String claims = decoded(token.bearer().split("\\.")[1]);

        assertThat(claims).contains("\"email\":\"someone@example.org\"").doesNotContain("loginId");
    }

    @Test
    void keepsATokenWhileItIsGoodAndMakesAnotherBeforeItStopsBeing() throws Exception {
        AtomicReference<Instant> now = new AtomicReference<>(NOW);
        Clock clock = new Clock() {
            @Override
            public java.time.ZoneId getZone() {
                return ZoneOffset.UTC;
            }

            @Override
            public Clock withZone(java.time.ZoneId zone) {
                return this;
            }

            @Override
            public Instant instant() {
                return now.get();
            }
        };
        EuskalmetToken token = new EuskalmetToken(pkcs8().toString(), "0xfingerprint", "", "Bidean", clock);

        String first = token.bearer();
        now.set(NOW.plus(Duration.ofMinutes(50)));
        assertThat(token.bearer()).isEqualTo(first);
        now.set(NOW.plus(Duration.ofMinutes(56)));
        assertThat(token.bearer()).isNotEqualTo(first);
    }

    @Test
    void readsAKeyWrittenEitherWay() throws Exception {
        // PKCS #8 is the older PKCS #1 key behind twenty-six bytes that say it is an RSA key.
        byte[] pkcs8 = pair.getPrivate().getEncoded();
        Path older = directory.resolve("older.pem");
        Files.writeString(older, pem("RSA PRIVATE KEY", Arrays.copyOfRange(pkcs8, 26, pkcs8.length)));

        assertThat(EuskalmetToken.read(older)).isEqualTo(pair.getPrivate());
        assertThat(EuskalmetToken.read(pkcs8())).isEqualTo(pair.getPrivate());
    }

    @Test
    void isNotConfiguredWithoutAKeyOrWithoutItsOwner() throws Exception {
        Clock clock = Clock.fixed(NOW, ZoneOffset.UTC);

        assertThat(new EuskalmetToken("", "", "", "Bidean", clock).configured()).isFalse();
        assertThat(new EuskalmetToken(pkcs8().toString(), "", "", "Bidean", clock).configured())
                .isFalse();
        assertThat(new EuskalmetToken("", "0xfingerprint", "", "Bidean", clock).configured())
                .isFalse();
        assertThat(new EuskalmetToken(pkcs8().toString(), "0xfingerprint", "", "Bidean", clock).configured())
                .isTrue();
    }

    @Test
    void saysWhichFileHoldsNoKeyWithoutSayingWhatItHolds() throws IOException {
        Path file = directory.resolve("not-a-key.pem");
        Files.writeString(file, "-----BEGIN PRIVATE KEY-----\nbm90IGEga2V5\n-----END PRIVATE KEY-----\n");

        assertThatThrownBy(() -> EuskalmetToken.read(file))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("not-a-key.pem")
                .hasMessageNotContaining("bm90IGEga2V5");
    }

    private Path pkcs8() throws IOException {
        Path file = directory.resolve("key.pem");
        Files.writeString(file, pem("PRIVATE KEY", pair.getPrivate().getEncoded()));
        return file;
    }

    static String pem(String kind, byte[] der) {
        return "-----BEGIN " + kind + "-----\n"
                + Base64.getMimeEncoder(64, "\n".getBytes(StandardCharsets.US_ASCII))
                        .encodeToString(der)
                + "\n-----END " + kind + "-----\n";
    }

    private static String decoded(String part) {
        return new String(Base64.getUrlDecoder().decode(part), StandardCharsets.UTF_8);
    }
}
