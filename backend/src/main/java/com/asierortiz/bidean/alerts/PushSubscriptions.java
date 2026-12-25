package com.asierortiz.bidean.alerts;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.OffsetDateTime;
import java.time.ZoneOffset;
import java.util.Collection;
import java.util.HexFormat;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.simple.JdbcClient;
import org.springframework.stereotype.Repository;
import tools.jackson.core.type.TypeReference;
import tools.jackson.databind.json.JsonMapper;

/** Subscriptions in PostgreSQL, alerts as JSONB. Management tokens are stored as SHA-256 hashes only. */
@Repository
class PushSubscriptions {

    private static final SecureRandom RANDOM = new SecureRandom();
    private static final TypeReference<List<Alert>> ALERTS = new TypeReference<>() {};

    private final JdbcClient jdbc;
    private final JsonMapper json;
    private final Clock clock;

    PushSubscriptions(JdbcClient jdbc, JsonMapper json, Clock clock) {
        this.jdbc = jdbc;
        this.json = json;
        this.clock = clock;
    }

    /**
     * Stores a subscription, replacing any for the same endpoint (a browser subscribing again).
     *
     * @return its id and a new management token, shown once
     */
    Created save(String endpoint, String p256dh, String auth, String lang, List<Alert> alerts) {
        UUID id = UUID.randomUUID();
        String token = newToken();
        OffsetDateTime now = now();
        UUID stored = jdbc.sql("""
                        INSERT INTO push_subscription (id, endpoint, p256dh, auth, token_hash, lang, alerts, created_at, updated_at)
                        VALUES (:id, :endpoint, :p256dh, :auth, :tokenHash, :lang, CAST(:alerts AS jsonb), :now, :now)
                        ON CONFLICT (endpoint) DO UPDATE SET
                            p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth, token_hash = EXCLUDED.token_hash,
                            lang = EXCLUDED.lang, alerts = EXCLUDED.alerts, updated_at = EXCLUDED.updated_at, failures = 0
                        RETURNING id
                        """)
                .param("id", id)
                .param("endpoint", endpoint)
                .param("p256dh", p256dh)
                .param("auth", auth)
                .param("tokenHash", hash(token))
                .param("lang", lang)
                .param("alerts", json.writeValueAsString(alerts))
                .param("now", now)
                .query(UUID.class)
                .single();
        return new Created(stored, token);
    }

    /** @return false when no subscription has that id and token */
    boolean update(UUID id, String token, String lang, List<Alert> alerts) {
        return jdbc.sql("""
                        UPDATE push_subscription SET lang = :lang, alerts = CAST(:alerts AS jsonb), updated_at = :now
                        WHERE id = :id AND token_hash = :tokenHash
                        """)
                        .param("id", id)
                        .param("tokenHash", hash(token))
                        .param("lang", lang)
                        .param("alerts", json.writeValueAsString(alerts))
                        .param("now", now())
                        .update()
                == 1;
    }

    /** @return false when no subscription has that id and token */
    boolean delete(UUID id, String token) {
        return jdbc.sql("DELETE FROM push_subscription WHERE id = :id AND token_hash = :tokenHash")
                        .param("id", id)
                        .param("tokenHash", hash(token))
                        .update()
                == 1;
    }

    Optional<PushSubscription> find(UUID id, String token) {
        return jdbc.sql("SELECT * FROM push_subscription WHERE id = :id AND token_hash = :tokenHash")
                .param("id", id)
                .param("tokenHash", hash(token))
                .query((rs, row) -> subscription(rs))
                .optional();
    }

    List<PushSubscription> all() {
        return jdbc.sql("SELECT * FROM push_subscription")
                .query((rs, row) -> subscription(rs))
                .list();
    }

    /** @return false when this notification was already sent */
    boolean recordDelivery(UUID subscription, String incident, String kind) {
        return jdbc.sql("""
                        INSERT INTO push_delivery (subscription_id, incident_id, kind, sent_at)
                        VALUES (:subscription, :incident, :kind, :now)
                        ON CONFLICT DO NOTHING
                        """)
                        .param("subscription", subscription)
                        .param("incident", incident)
                        .param("kind", kind)
                        .param("now", now())
                        .update()
                == 1;
    }

    /** Whether a browser has been told of an incident, as something on the road or as what closes it. */
    boolean toldOf(UUID subscription, String incident) {
        return jdbc.sql("""
                        SELECT count(*) FROM push_delivery
                        WHERE subscription_id = :subscription AND incident_id = :incident
                          AND kind IN ('OPENED', 'CLOSED')
                        """)
                        .param("subscription", subscription)
                        .param("incident", incident)
                        .query(Integer.class)
                        .single()
                > 0;
    }

    /** What every browser has been told of some incidents: one question for a whole look at the roads. */
    Set<Told> told(Collection<String> incidents) {
        if (incidents.isEmpty()) {
            return Set.of();
        }
        return Set.copyOf(jdbc.sql(
                        "SELECT subscription_id, incident_id, kind FROM push_delivery WHERE incident_id IN (:incidents)")
                .param("incidents", incidents)
                .query((rs, row) -> new Told(
                        rs.getObject("subscription_id", UUID.class), rs.getString("incident_id"), rs.getString("kind")))
                .list());
    }

    void succeeded(UUID id) {
        jdbc.sql("UPDATE push_subscription SET last_sent_at = :now, failures = 0 WHERE id = :id")
                .param("id", id)
                .param("now", now())
                .update();
    }

    /** @return the consecutive failures so far */
    int failed(UUID id) {
        return jdbc.sql("UPDATE push_subscription SET failures = failures + 1 WHERE id = :id RETURNING failures")
                .param("id", id)
                .query(Integer.class)
                .optional()
                .orElse(0);
    }

    void remove(UUID id) {
        jdbc.sql("DELETE FROM push_subscription WHERE id = :id").param("id", id).update();
    }

    private PushSubscription subscription(java.sql.ResultSet rs) throws java.sql.SQLException {
        return new PushSubscription(
                rs.getObject("id", UUID.class),
                rs.getString("endpoint"),
                rs.getString("p256dh"),
                rs.getString("auth"),
                rs.getString("lang"),
                json.readValue(rs.getString("alerts"), ALERTS));
    }

    private OffsetDateTime now() {
        return OffsetDateTime.ofInstant(clock.instant(), ZoneOffset.UTC);
    }

    private static String newToken() {
        byte[] bytes = new byte[32];
        RANDOM.nextBytes(bytes);
        return WebPushCrypto.base64url(bytes);
    }

    static String hash(String token) {
        try {
            return HexFormat.of()
                    .formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    record Created(UUID id, String token) {}

    /** @param kind what was said of the incident: that it is there, that it closes the road, or that it cleared */
    record Told(UUID subscription, String incident, String kind) {}
}
