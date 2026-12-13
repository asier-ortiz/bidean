package com.asierortiz.bidean.feeds;

/** A feed could not be downloaded or understood, even after retrying. */
public class FeedUnavailableException extends RuntimeException {

    public FeedUnavailableException(String message, Throwable cause) {
        super(message, cause);
    }
}
