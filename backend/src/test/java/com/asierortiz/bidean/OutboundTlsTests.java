package com.asierortiz.bidean;

import static org.assertj.core.api.Assertions.assertThat;

import java.security.KeyStore;
import java.security.MessageDigest;
import java.security.cert.X509Certificate;
import java.util.Collections;
import java.util.HexFormat;
import java.util.List;
import org.junit.jupiter.api.Test;
import org.springframework.core.io.DefaultResourceLoader;

class OutboundTlsTests {

    static final String IZENPE_SHA256 = "2530cc8e98321502bad96f9b1fba1b099e2d299e0f4548bb914f363bc0d4531f";

    final KeyStore store = OutboundTlsConfiguration.trustStore(
            new DefaultResourceLoader().getResource(OutboundTlsConfiguration.EXTRA_ROOTS));

    @Test
    void addsExactlyThePinnedIzenpeRoot() throws Exception {
        List<X509Certificate> extra = Collections.list(store.aliases()).stream()
                .filter(alias -> alias.startsWith("extra-"))
                .map(alias -> (X509Certificate) entry(alias))
                .toList();

        assertThat(extra).singleElement().satisfies(root -> {
            assertThat(root.getSubjectX500Principal().getName()).contains("CN=Izenpe.com");
            assertThat(sha256(root)).isEqualTo(IZENPE_SHA256);
        });
    }

    @Test
    void keepsEveryRootTheJdkTrusts() throws Exception {
        assertThat(Collections.list(store.aliases()))
                .filteredOn(alias -> alias.startsWith("jdk-"))
                .hasSizeGreaterThan(100);
    }

    private java.security.cert.Certificate entry(String alias) {
        try {
            return store.getCertificate(alias);
        } catch (java.security.KeyStoreException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String sha256(X509Certificate certificate) throws Exception {
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(certificate.getEncoded()));
    }
}
