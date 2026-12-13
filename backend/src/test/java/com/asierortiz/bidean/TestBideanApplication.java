package com.asierortiz.bidean;

import org.springframework.boot.SpringApplication;

/** Runs the application against a throwaway Testcontainers database instead of the Docker Compose one. */
public class TestBideanApplication {

    public static void main(String[] args) {
        SpringApplication.from(BideanApplication::main)
                .with(TestcontainersConfiguration.class)
                .run(args);
    }
}
