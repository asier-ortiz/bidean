package com.asierortiz.bidean.alerts;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatExceptionOfType;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyPair;
import java.security.Signature;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.time.Instant;
import java.util.Base64;
import org.junit.jupiter.api.Test;

class WebPushCryptoTests {

    /**
     * The worked example of RFC 8291 section 5: with its keys and salt, the body must be byte for byte
     * the one in the RFC.
     */
    @Test
    void producesTheRfc8291Example() throws GeneralSecurityException {
        byte[] plaintext = "When I grow up, I want to be a watermelon".getBytes(StandardCharsets.US_ASCII);
        byte[] userAgentPublic = WebPushCrypto.fromBase64url(
                "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4");
        byte[] authSecret = WebPushCrypto.fromBase64url("BTBZMqHH6r4Tts7J_aSIgg");
        byte[] serverPrivate = WebPushCrypto.fromBase64url("yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw");
        byte[] serverPublic = WebPushCrypto.fromBase64url(
                "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8");
        byte[] salt = WebPushCrypto.fromBase64url("DGv6ra1nlYgDCS1FRnbzlw");
        KeyPair server =
                new KeyPair(WebPushCrypto.decodePublicKey(serverPublic), WebPushCrypto.decodePrivateKey(serverPrivate));

        byte[] body = WebPushCrypto.encrypt(plaintext, userAgentPublic, authSecret, server, salt);

        assertThat(WebPushCrypto.base64url(body))
                .isEqualTo(
                        "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN");
    }

    @Test
    void encryptsWhatTheBrowserCanDecrypt() throws GeneralSecurityException {
        KeyPair browser = WebPushCrypto.generateKeyPair();
        byte[] browserPublic = WebPushCrypto.encode((ECPublicKey) browser.getPublic());
        byte[] auth = new byte[16];

        byte[] body =
                WebPushCrypto.encrypt("Accidente en la AP-68".getBytes(StandardCharsets.UTF_8), browserPublic, auth);

        assertThat(new String(
                        WebPushCrypto.decrypt(body, browser.getPrivate(), browserPublic, auth), StandardCharsets.UTF_8))
                .isEqualTo("Accidente en la AP-68");
    }

    @Test
    void rejectsKeysThatAreNotUncompressedP256() {
        assertThatExceptionOfType(GeneralSecurityException.class)
                .isThrownBy(() -> WebPushCrypto.decodePublicKey(new byte[33]));
    }

    @Test
    void signsAVapidTokenForThePushServicesOrigin() throws Exception {
        KeyPair keys = WebPushCrypto.generateKeyPair();
        Vapid vapid = new Vapid(
                WebPushCrypto.encode((ECPublicKey) keys.getPublic()),
                (ECPrivateKey) keys.getPrivate(),
                "https://github.com/asier-ortiz/bidean");

        String header = vapid.authorization(
                URI.create("https://fcm.googleapis.com/fcm/send/abc"), Instant.parse("2026-12-13T10:00:00Z"));

        String token = header.substring("vapid t=".length(), header.indexOf(", k="));
        String[] parts = token.split("\\.");
        String claims = new String(Base64.getUrlDecoder().decode(parts[1]), StandardCharsets.UTF_8);
        assertThat(claims)
                .contains("\"aud\":\"https://fcm.googleapis.com\"")
                .contains("\"exp\":" + Instant.parse("2026-12-13T22:00:00Z").getEpochSecond());
        Signature verifier = Signature.getInstance("SHA256withECDSAinP1363Format");
        verifier.initVerify(keys.getPublic());
        verifier.update((parts[0] + "." + parts[1]).getBytes(StandardCharsets.US_ASCII));
        assertThat(verifier.verify(Base64.getUrlDecoder().decode(parts[2]))).isTrue();
    }
}
