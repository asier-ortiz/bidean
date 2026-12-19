package com.asierortiz.bidean;

import java.util.List;
import org.jspecify.annotations.Nullable;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.context.properties.bind.DefaultValue;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.userdetails.User;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.crypto.factory.PasswordEncoderFactories;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.provisioning.InMemoryUserDetailsManager;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.HttpStatusEntryPoint;
import org.springframework.security.web.authentication.logout.HttpStatusReturningLogoutSuccessHandler;

/**
 * Two kinds of API. The admin area ({@code /api/v1/admin/**}) is for one administrator: a session
 * cookie after logging in, CSRF protection in the form single-page apps use (a readable XSRF-TOKEN
 * cookie echoed as a header), and status codes instead of login pages. Everything else is public,
 * stateless and cookie-free, so it needs no CSRF protection.
 */
@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(SecurityConfiguration.AdminProperties.class)
class SecurityConfiguration {

    private static final Logger log = LoggerFactory.getLogger(SecurityConfiguration.class);

    static final String ADMIN = "/api/*/admin/**";

    @Bean
    @Order(1)
    SecurityFilterChain adminApi(HttpSecurity http, LoginAttempts attempts) throws Exception {
        return http.securityMatcher(ADMIN)
                .authorizeHttpRequests(requests -> requests.requestMatchers("/api/*/admin/login")
                        .permitAll()
                        .anyRequest()
                        .hasRole("ADMIN"))
                .formLogin(login -> login.loginProcessingUrl("/api/v1/admin/login")
                        .successHandler((request, response, authentication) ->
                                response.setStatus(HttpStatus.NO_CONTENT.value()))
                        .failureHandler((request, response, exception) -> {
                            // Counted, and the address turned away after a few (RequestLimitFilter).
                            attempts.failed(request.getRemoteAddr());
                            response.setStatus(HttpStatus.UNAUTHORIZED.value());
                        }))
                .logout(logout -> logout.logoutUrl("/api/v1/admin/logout")
                        .logoutSuccessHandler(new HttpStatusReturningLogoutSuccessHandler(HttpStatus.NO_CONTENT)))
                .csrf(csrf -> csrf.spa())
                // No saved request to return to after login (there are no login pages to return from),
                // so an anonymous 401 creates no session either.
                .requestCache(cache -> cache.disable())
                .exceptionHandling(
                        errors -> errors.authenticationEntryPoint(new HttpStatusEntryPoint(HttpStatus.UNAUTHORIZED)))
                .build();
    }

    @Bean
    @Order(2)
    SecurityFilterChain publicApi(HttpSecurity http) throws Exception {
        return http.authorizeHttpRequests(requests -> requests.anyRequest().permitAll())
                .csrf(csrf -> csrf.disable())
                .sessionManagement(sessions -> sessions.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
                .requestCache(cache -> cache.disable())
                .build();
    }

    @Bean
    PasswordEncoder passwordEncoder() {
        return PasswordEncoderFactories.createDelegatingPasswordEncoder();
    }

    /**
     * The one administrator, from {@code bidean.admin.*} (environment variables in production). Without
     * a password the admin area stays closed: no password is generated or logged.
     */
    @Bean
    UserDetailsService administrators(AdminProperties properties, PasswordEncoder encoder) {
        String password = properties.password();
        if (password == null || password.isBlank()) {
            log.info("Admin area disabled: set bidean.admin.password (BIDEAN_ADMIN_PASSWORD) to enable it");
            return new InMemoryUserDetailsManager(List.of());
        }
        // An encoded value ({bcrypt}…) is used as is; a plain one is hashed now, never kept in memory as text.
        String encoded = password.startsWith("{") ? password : encoder.encode(password);
        UserDetails admin = User.withUsername(properties.username())
                .password(encoded)
                .roles("ADMIN")
                .build();
        return new InMemoryUserDetailsManager(admin);
    }

    /**
     * @param password the administrator's password, plain or encoded with its {@code {id}} prefix
     */
    @ConfigurationProperties("bidean.admin")
    record AdminProperties(
            @DefaultValue("admin") String username,
            @Nullable String password) {}
}
