package com.asierortiz.bidean.history;

/** A published record the history cannot use; the import skips it and counts it. */
class UnusableRecordException extends RuntimeException {

    UnusableRecordException(String message) {
        super(message);
    }
}
