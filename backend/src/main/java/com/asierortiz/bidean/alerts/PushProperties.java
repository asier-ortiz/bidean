package com.asierortiz.bidean.alerts;

import java.util.List;
import org.jspecify.annotations.Nullable;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;

/**
 * @param publicKey VAPID public key, base64url; with {@code privateKey}, overrides the generated pair
 * @param privateKey VAPID private key, base64url P-256 scalar
 * @param subject contact for push service operators, a {@code mailto:} or {@code https:} URL
 * @param allowedHosts push services a subscription may point at, as host names or {@code .suffix}es:
 *     endpoints come from browsers, and anything else would let a client make this server send
 *     requests wherever it likes
 * @param allowHttp accept plain http endpoints, for tests only
 */
@ConfigurationProperties("bidean.push")
record PushProperties(
        @Nullable String publicKey,
        @Nullable String privateKey,
        String subject,
        List<String> allowedHosts,
        @DefaultValue("false") boolean allowHttp) {

    boolean allows(java.net.URI endpoint) {
        String scheme = endpoint.getScheme();
        String host = endpoint.getHost();
        if (host == null || !("https".equals(scheme) || (allowHttp && "http".equals(scheme)))) {
            return false;
        }
        return allowedHosts.stream()
                .anyMatch(allowed -> allowed.startsWith(".") ? host.endsWith(allowed) : host.equals(allowed));
    }
}
