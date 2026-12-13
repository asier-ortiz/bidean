package com.asierortiz.bidean.shared;

/**
 * Name of the SSL bundle every outbound HTTP client uses.
 *
 * <p>Most Basque public-sector hosts ({@code api.euskadi.eus}, {@code www.trafikoa.eus},
 * {@code www.vitoria-gasteiz.org}) chain up to the Izenpe.com root, which browsers and operating
 * systems trust but the JDK does not ship. The bundle trusts the JDK's roots plus that one, so
 * certificates are still fully validated.
 */
public final class OutboundTls {

    public static final String BUNDLE = "outbound";

    private OutboundTls() {}
}
