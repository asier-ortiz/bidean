package com.asierortiz.bidean;

import com.asierortiz.bidean.shared.OutboundTls;
import java.io.IOException;
import java.io.InputStream;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.security.cert.Certificate;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.Arrays;
import javax.net.ssl.TrustManagerFactory;
import javax.net.ssl.X509TrustManager;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.autoconfigure.ssl.SslBundleRegistrar;
import org.springframework.boot.ssl.SslBundle;
import org.springframework.boot.ssl.SslStoreBundle;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.Resource;

/** Registers the {@link OutboundTls#BUNDLE} SSL bundle: the JDK's trusted roots plus the Izenpe.com root. */
@Configuration(proxyBeanMethods = false)
class OutboundTlsConfiguration {

    /**
     * The Izenpe.com root CA (Izenpe S.A., valid 2007–2037), SHA-256 fingerprint
     * {@code 25:30:CC:8E:98:32:15:02:BA:D9:6F:9B:1F:BA:1B:09:9E:2D:29:9E:0F:45:48:BB:91:4F:36:3B:C0:D4:53:1F},
     * exported from the macOS system root store; {@code OutboundTlsTests} pins the fingerprint.
     */
    static final String EXTRA_ROOTS = "classpath:tls/izenpe-root-ca.pem";

    @Bean
    SslBundleRegistrar outboundTrust(@Value(EXTRA_ROOTS) Resource extraRoots) {
        return registry -> registry.registerBundle(
                OutboundTls.BUNDLE, SslBundle.of(SslStoreBundle.of(null, null, trustStore(extraRoots))));
    }

    static KeyStore trustStore(Resource extraRoots) {
        try {
            KeyStore store = KeyStore.getInstance(KeyStore.getDefaultType());
            store.load(null, null);
            int index = 0;
            for (X509Certificate root : jdkTrustManager().getAcceptedIssuers()) {
                store.setCertificateEntry("jdk-" + index++, root);
            }
            try (InputStream pem = extraRoots.getInputStream()) {
                for (Certificate root : CertificateFactory.getInstance("X.509").generateCertificates(pem)) {
                    store.setCertificateEntry("extra-" + index++, root);
                }
            }
            return store;
        } catch (GeneralSecurityException | IOException e) {
            throw new IllegalStateException("Cannot build the outbound trust store", e);
        }
    }

    private static X509TrustManager jdkTrustManager() throws GeneralSecurityException {
        TrustManagerFactory factory = TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
        factory.init((KeyStore) null);
        return Arrays.stream(factory.getTrustManagers())
                .filter(X509TrustManager.class::isInstance)
                .map(X509TrustManager.class::cast)
                .findFirst()
                .orElseThrow(() -> new IllegalStateException("The JDK has no X.509 trust manager"));
    }
}
