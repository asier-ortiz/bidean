package com.asierortiz.bidean.alerts;

import java.io.ByteArrayOutputStream;
import java.math.BigInteger;
import java.nio.ByteBuffer;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyFactory;
import java.security.KeyPair;
import java.security.KeyPairGenerator;
import java.security.PrivateKey;
import java.security.PublicKey;
import java.security.SecureRandom;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.security.spec.ECGenParameterSpec;
import java.security.spec.ECParameterSpec;
import java.security.spec.ECPoint;
import java.security.spec.ECPrivateKeySpec;
import java.security.spec.ECPublicKeySpec;
import java.util.Arrays;
import java.util.Base64;
import javax.crypto.Cipher;
import javax.crypto.KeyAgreement;
import javax.crypto.Mac;
import javax.crypto.spec.GCMParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * The cryptography of Web Push, with nothing but the JDK: message encryption for a browser's
 * subscription (RFC 8291, the {@code aes128gcm} content coding of RFC 8188) and P-256 keys in the
 * uncompressed, base64url form push services and browsers use.
 */
final class WebPushCrypto {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final Base64.Encoder BASE64URL = Base64.getUrlEncoder().withoutPadding();
    private static final Base64.Decoder BASE64URL_DECODER = Base64.getUrlDecoder();

    /** One record holds the whole message: notifications are far below this. */
    static final int RECORD_SIZE = 4096;

    private static final ECParameterSpec P256 = p256();

    private WebPushCrypto() {}

    /**
     * Encrypts a message for one subscription.
     *
     * @param userAgentPublicKey the subscription's {@code p256dh} key, uncompressed (65 bytes)
     * @param authSecret the subscription's {@code auth} secret (16 bytes)
     * @return the body to send: header (salt, record size, our public key) and the ciphertext
     */
    static byte[] encrypt(byte[] plaintext, byte[] userAgentPublicKey, byte[] authSecret)
            throws GeneralSecurityException {
        KeyPair ephemeral = generateKeyPair();
        byte[] salt = new byte[16];
        RANDOM.nextBytes(salt);
        return encrypt(plaintext, userAgentPublicKey, authSecret, ephemeral, salt);
    }

    static byte[] encrypt(
            byte[] plaintext, byte[] userAgentPublicKey, byte[] authSecret, KeyPair ephemeral, byte[] salt)
            throws GeneralSecurityException {
        byte[] serverPublicKey = encode((ECPublicKey) ephemeral.getPublic());
        byte[] sharedSecret = agree(ephemeral.getPrivate(), decodePublicKey(userAgentPublicKey));

        // RFC 8291 section 3.4: mix the auth secret and both public keys into the input key material.
        byte[] keyInfo =
                concat("WebPush: info\0".getBytes(StandardCharsets.US_ASCII), userAgentPublicKey, serverPublicKey);
        byte[] inputKey = hkdf(authSecret, sharedSecret, keyInfo, 32);

        // RFC 8188: content encryption key and nonce from the salt.
        byte[] contentKey =
                hkdf(salt, inputKey, "Content-Encoding: aes128gcm\0".getBytes(StandardCharsets.US_ASCII), 16);
        byte[] nonce = hkdf(salt, inputKey, "Content-Encoding: nonce\0".getBytes(StandardCharsets.US_ASCII), 12);

        // A single, last record: the plaintext followed by the 0x02 delimiter.
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, new SecretKeySpec(contentKey, "AES"), new GCMParameterSpec(128, nonce));
        byte[] ciphertext = cipher.doFinal(concat(plaintext, new byte[] {2}));

        ByteBuffer body = ByteBuffer.allocate(16 + 4 + 1 + serverPublicKey.length + ciphertext.length);
        body.put(salt)
                .putInt(RECORD_SIZE)
                .put((byte) serverPublicKey.length)
                .put(serverPublicKey)
                .put(ciphertext);
        return body.array();
    }

    /** Reverses {@link #encrypt}, as a browser would; used by tests to read what was sent. */
    static byte[] decrypt(byte[] body, PrivateKey userAgentPrivateKey, byte[] userAgentPublicKey, byte[] authSecret)
            throws GeneralSecurityException {
        ByteBuffer buffer = ByteBuffer.wrap(body);
        byte[] salt = new byte[16];
        buffer.get(salt);
        buffer.getInt();
        byte[] serverPublicKey = new byte[buffer.get() & 0xff];
        buffer.get(serverPublicKey);
        byte[] ciphertext = new byte[buffer.remaining()];
        buffer.get(ciphertext);

        byte[] sharedSecret = agree(userAgentPrivateKey, decodePublicKey(serverPublicKey));
        byte[] keyInfo =
                concat("WebPush: info\0".getBytes(StandardCharsets.US_ASCII), userAgentPublicKey, serverPublicKey);
        byte[] inputKey = hkdf(authSecret, sharedSecret, keyInfo, 32);
        byte[] contentKey =
                hkdf(salt, inputKey, "Content-Encoding: aes128gcm\0".getBytes(StandardCharsets.US_ASCII), 16);
        byte[] nonce = hkdf(salt, inputKey, "Content-Encoding: nonce\0".getBytes(StandardCharsets.US_ASCII), 12);

        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, new SecretKeySpec(contentKey, "AES"), new GCMParameterSpec(128, nonce));
        byte[] padded = cipher.doFinal(ciphertext);
        int end = padded.length - 1;
        while (end >= 0 && padded[end] == 0) {
            end--;
        }
        return Arrays.copyOf(padded, end);
    }

    static KeyPair generateKeyPair() throws GeneralSecurityException {
        KeyPairGenerator generator = KeyPairGenerator.getInstance("EC");
        generator.initialize(new ECGenParameterSpec("secp256r1"), RANDOM);
        return generator.generateKeyPair();
    }

    /** {@code 0x04 || x || y}, 65 bytes. */
    static byte[] encode(ECPublicKey key) {
        return concat(
                new byte[] {4},
                unsigned(key.getW().getAffineX()),
                unsigned(key.getW().getAffineY()));
    }

    /** The private scalar, 32 bytes. */
    static byte[] encode(ECPrivateKey key) {
        return unsigned(key.getS());
    }

    static ECPublicKey decodePublicKey(byte[] uncompressed) throws GeneralSecurityException {
        if (uncompressed.length != 65 || uncompressed[0] != 4) {
            throw new GeneralSecurityException("Not an uncompressed P-256 public key");
        }
        BigInteger x = new BigInteger(1, Arrays.copyOfRange(uncompressed, 1, 33));
        BigInteger y = new BigInteger(1, Arrays.copyOfRange(uncompressed, 33, 65));
        return (ECPublicKey) KeyFactory.getInstance("EC").generatePublic(new ECPublicKeySpec(new ECPoint(x, y), P256));
    }

    static ECPrivateKey decodePrivateKey(byte[] scalar) throws GeneralSecurityException {
        return (ECPrivateKey)
                KeyFactory.getInstance("EC").generatePrivate(new ECPrivateKeySpec(new BigInteger(1, scalar), P256));
    }

    static String base64url(byte[] bytes) {
        return BASE64URL.encodeToString(bytes);
    }

    static byte[] fromBase64url(String text) {
        return BASE64URL_DECODER.decode(
                text.strip().replace('+', '-').replace('/', '_').replace("=", ""));
    }

    private static byte[] agree(PrivateKey own, PublicKey theirs) throws GeneralSecurityException {
        KeyAgreement agreement = KeyAgreement.getInstance("ECDH");
        agreement.init(own);
        agreement.doPhase(theirs, true);
        return agreement.generateSecret();
    }

    /** HKDF with SHA-256 (RFC 5869), extract then a single expand block: every length here is at most 32. */
    private static byte[] hkdf(byte[] salt, byte[] inputKey, byte[] info, int length) throws GeneralSecurityException {
        Mac mac = Mac.getInstance("HmacSHA256");
        mac.init(new SecretKeySpec(salt, "HmacSHA256"));
        byte[] pseudoRandomKey = mac.doFinal(inputKey);
        mac.init(new SecretKeySpec(pseudoRandomKey, "HmacSHA256"));
        mac.update(info);
        mac.update((byte) 1);
        return Arrays.copyOf(mac.doFinal(), length);
    }

    /** A coordinate as exactly 32 bytes, without BigInteger's sign byte or with its leading zeros restored. */
    private static byte[] unsigned(BigInteger value) {
        byte[] bytes = value.toByteArray();
        if (bytes.length == 32) {
            return bytes;
        }
        byte[] fixed = new byte[32];
        if (bytes.length > 32) {
            System.arraycopy(bytes, bytes.length - 32, fixed, 0, 32);
        } else {
            System.arraycopy(bytes, 0, fixed, 32 - bytes.length, bytes.length);
        }
        return fixed;
    }

    private static byte[] concat(byte[]... parts) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        for (byte[] part : parts) {
            out.writeBytes(part);
        }
        return out.toByteArray();
    }

    private static ECParameterSpec p256() {
        try {
            return ((ECPublicKey) generateKeyPair().getPublic()).getParams();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("The JDK has no P-256 curve", e);
        }
    }
}
