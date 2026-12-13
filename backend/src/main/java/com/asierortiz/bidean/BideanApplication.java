package com.asierortiz.bidean;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.modulith.Modulithic;

/**
 * Bidean: live and historical road traffic for the Basque Country.
 *
 * <p>A modular monolith: every direct sub-package is an application module whose boundaries are
 * verified by {@code ModularityTests}. Modules talk to each other through published events or
 * through the types they expose at their package root.
 */
@SpringBootApplication
@Modulithic(sharedModules = "shared")
public class BideanApplication {

    public static void main(String[] args) {
        SpringApplication.run(BideanApplication.class, args);
    }
}
