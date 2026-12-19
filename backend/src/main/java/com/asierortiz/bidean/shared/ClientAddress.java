package com.asierortiz.bidean.shared;

import java.net.Inet6Address;
import java.net.InetAddress;
import java.util.HexFormat;
import java.util.Optional;
import org.jspecify.annotations.Nullable;

/**
 * Whom a request counts against, in the limits that keep one client from taking the server from the
 * rest. Behind the reverse proxy a request's address is the visitor's own
 * ({@code server.forward-headers-strategy}).
 */
public final class ClientAddress {

    private ClientAddress() {}

    /**
     * @param remoteAddress the address a request comes from
     * @return what its requests are counted under: an IPv4 address as it is, an IPv6 one by its /64,
     *     which is what one subscriber is given and could otherwise change address at will. Empty for an
     *     address of the server's own network: the page server while it renders, a health check, a
     *     developer's machine. Those are never counted, and neither is everybody at once should a proxy
     *     in front ever fail to say who the visitor is.
     */
    public static Optional<String> counted(@Nullable String remoteAddress) {
        if (remoteAddress == null || remoteAddress.isBlank()) {
            return Optional.empty();
        }
        InetAddress address;
        try {
            address = InetAddress.ofLiteral(remoteAddress);
        } catch (IllegalArgumentException e) {
            // Not an address at all: counted under whatever it says.
            return Optional.of(remoteAddress);
        }
        if (internal(address)) {
            return Optional.empty();
        }
        if (address instanceof Inet6Address) {
            return Optional.of(HexFormat.of().formatHex(address.getAddress(), 0, 8) + "/64");
        }
        return Optional.of(address.getHostAddress());
    }

    private static boolean internal(InetAddress address) {
        return address.isLoopbackAddress()
                || address.isSiteLocalAddress()
                || address.isLinkLocalAddress()
                || address.isAnyLocalAddress()
                // IPv6 unique local addresses (fc00::/7), which isSiteLocalAddress does not know.
                || (address instanceof Inet6Address && (address.getAddress()[0] & 0xfe) == 0xfc);
    }
}
