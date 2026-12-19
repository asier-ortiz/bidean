package com.asierortiz.bidean;

import com.asierortiz.bidean.shared.ClientAddress;
import com.github.benmanes.caffeine.cache.Cache;
import com.github.benmanes.caffeine.cache.Caffeine;
import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.MeterRegistry;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import java.time.Duration;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicInteger;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.ProblemDetail;
import org.springframework.stereotype.Component;
import org.springframework.web.ErrorResponseException;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.HandlerExceptionResolver;

/**
 * Caps what one address may ask of the API in a minute, before anything else looks at the request, so
 * that a single client asking without pause cannot take the server from everybody else. The cap is far
 * above what a visitor needs (a page asks for a dozen things; the one with most cameras for some 120 as
 * it opens, and little after), because behind a mobile network or an office many visitors share one
 * address.
 *
 * <p>It does nothing against requests spread over thousands of addresses: that is for whatever stands
 * in front of the server.
 *
 * <p>The admin area's login is also closed here to an address that has tried too many wrong passwords
 * (see {@link LoginAttempts}).
 */
@Component
// Before Spring Security's filters: an address over its limit costs the server nothing more.
@Order(Ordered.HIGHEST_PRECEDENCE + 10)
class RequestLimitFilter extends OncePerRequestFilter {

    static final Duration WINDOW = Duration.ofMinutes(1);

    private final int requestsPerMinute;
    private final LoginAttempts logins;
    private final HandlerExceptionResolver errors;
    private final Counter overTheLimit;
    private final Counter loginsRefused;

    /** Each address's requests in its current minute, which starts with the first of them. */
    private final Cache<String, AtomicInteger> requests =
            Caffeine.newBuilder().expireAfterWrite(WINDOW).maximumSize(100_000).build();

    RequestLimitFilter(
            @Value("${bidean.limits.requests-per-minute:1200}") int requestsPerMinute,
            LoginAttempts logins,
            // Answers as a controller would: the same problem details, in what the client accepts.
            @Qualifier("handlerExceptionResolver") HandlerExceptionResolver errors,
            MeterRegistry registry) {
        this.requestsPerMinute = requestsPerMinute;
        this.logins = logins;
        this.errors = errors;
        this.overTheLimit = refused(registry, "requests");
        this.loginsRefused = refused(registry, "logins");
    }

    private static Counter refused(MeterRegistry registry, String limit) {
        return Counter.builder("bidean.requests.refused")
                .description("Requests turned away by a limit on what one address may ask")
                .tag("limit", limit)
                .register(registry);
    }

    @Override
    protected boolean shouldNotFilter(HttpServletRequest request) {
        return !request.getRequestURI().startsWith("/api/");
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String address = request.getRemoteAddr();
        if (isLogin(request) && logins.blocked(address)) {
            loginsRefused.increment();
            refuse(request, response, LoginAttempts.WINDOW, "Too many wrong passwords from this address; try later");
            return;
        }
        Optional<String> client = ClientAddress.counted(address);
        if (client.isPresent() && used(client.get()) > requestsPerMinute) {
            overTheLimit.increment();
            refuse(request, response, WINDOW, "Too many requests from this address; try again in a minute");
            return;
        }
        chain.doFilter(request, response);
    }

    private int used(String client) {
        return requests.get(client, any -> new AtomicInteger()).incrementAndGet();
    }

    private static boolean isLogin(HttpServletRequest request) {
        return "POST".equals(request.getMethod()) && request.getRequestURI().endsWith("/admin/login");
    }

    private void refuse(HttpServletRequest request, HttpServletResponse response, Duration retryAfter, String detail) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(HttpStatus.TOO_MANY_REQUESTS, detail);
        problem.setTitle("Too many requests");
        ErrorResponseException tooMany = new ErrorResponseException(HttpStatus.TOO_MANY_REQUESTS, problem, null);
        tooMany.getHeaders().set(HttpHeaders.RETRY_AFTER, Long.toString(retryAfter.toSeconds()));
        errors.resolveException(request, response, null, tooMany);
    }
}
