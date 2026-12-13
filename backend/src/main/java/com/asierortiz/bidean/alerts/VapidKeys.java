package com.asierortiz.bidean.alerts;

import java.security.GeneralSecurityException;
import java.security.KeyPair;
import java.security.interfaces.ECPrivateKey;
import java.security.interfaces.ECPublicKey;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Component;

/**
 * The server's VAPID identity: the configured key pair, or else one generated on first use and kept in
 * the database, since every subscription is bound to the public key it was created with.
 */
@Component
class VapidKeys {

    private static final Logger log = LoggerFactory.getLogger(VapidKeys.class);

    private final PushProperties properties;
    private final JdbcClient jdbc;
    private final Clock clock;
    private volatile Vapid vapid;

    VapidKeys(PushProperties properties, JdbcClient jdbc, Clock clock) {
        this.properties = properties;
        this.jdbc = jdbc;
        this.clock = clock;
    }

    Vapid get() {
        Vapid current = vapid;
        if (current == null) {
            synchronized (this) {
                current = vapid;
                if (current == null) {
                    current = load();
                    vapid = current;
                }
            }
        }
        return current;
    }

    private Vapid load() {
        try {
            // Blank counts as unset: compose passes empty variables through.
            if (hasText(properties.publicKey()) && hasText(properties.privateKey())) {
                return vapid(
                        java.util.Objects.requireNonNull(properties.publicKey()),
                        java.util.Objects.requireNonNull(properties.privateKey()));
            }
            var stored = jdbc.sql("SELECT public_key, private_key FROM vapid_key WHERE id = 1")
                    .query((rs, row) -> new String[] {rs.getString(1), rs.getString(2)})
                    .optional();
            if (stored.isPresent()) {
                return vapid(stored.get()[0], stored.get()[1]);
            }
            KeyPair pair = WebPushCrypto.generateKeyPair();
            String publicKey = WebPushCrypto.base64url(WebPushCrypto.encode((ECPublicKey) pair.getPublic()));
            String privateKey = WebPushCrypto.base64url(WebPushCrypto.encode((ECPrivateKey) pair.getPrivate()));
            jdbc.sql("""
                            INSERT INTO vapid_key (id, public_key, private_key, created_at) VALUES (1, :public, :private, :now)
                            ON CONFLICT (id) DO NOTHING
                            """)
                    .param("public", publicKey)
                    .param("private", privateKey)
                    .param("now", OffsetDateTime.ofInstant(clock.instant(), ZoneOffset.UTC))
                    .update();
            log.info("Generated a VAPID key pair; set bidean.push.public-key and private-key to choose your own");
            // Read back: another instance may have stored its pair first.
            return load();
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("Unusable VAPID key", e);
        }
    }

    private static boolean hasText(@org.jspecify.annotations.Nullable String value) {
        return value != null && !value.isBlank();
    }

    private Vapid vapid(String publicKey, String privateKey) throws GeneralSecurityException {
        return new Vapid(
                WebPushCrypto.fromBase64url(publicKey),
                WebPushCrypto.decodePrivateKey(WebPushCrypto.fromBase64url(privateKey)),
                properties.subject());
    }
}
