package com.asierortiz.bidean.shared;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

class ClientAddressTests {

    @Test
    void countsAVisitorUnderItsAddress() {
        assertThat(ClientAddress.counted("203.0.113.7")).contains("203.0.113.7");
    }

    @Test
    void countsEveryAddressOfOneIpv6SubscriberTogether() {
        // One /64 is what a home or a phone is given: its addresses are one client's.
        assertThat(ClientAddress.counted("2001:db8:12:34:aaaa:bbbb:cccc:dddd")).contains("20010db800120034/64");
        assertThat(ClientAddress.counted("2001:db8:12:34::1")).contains("20010db800120034/64");
        assertThat(ClientAddress.counted("2001:db8:12:35::1")).contains("20010db800120035/64");
    }

    @ParameterizedTest
    @ValueSource(strings = {"127.0.0.1", "10.0.4.75", "172.18.0.5", "192.168.1.20", "169.254.3.4", "::1", "fd00::5"})
    void neverCountsTheServersOwnNetwork(String address) {
        // The page server as it renders, a health check, a developer's machine.
        assertThat(ClientAddress.counted(address)).isEmpty();
    }

    @Test
    void countsWhatIsNotAnAddressUnderWhatItSays() {
        assertThat(ClientAddress.counted("unknown")).contains("unknown");
        assertThat(ClientAddress.counted(null)).isEmpty();
        assertThat(ClientAddress.counted(" ")).isEmpty();
    }
}
