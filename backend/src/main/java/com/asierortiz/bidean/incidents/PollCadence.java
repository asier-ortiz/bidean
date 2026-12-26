package com.asierortiz.bidean.incidents;

import java.time.Duration;
import java.time.Instant;
import org.jspecify.annotations.Nullable;

/**
 * When to ask the live feed again. Its publisher keeps a clock: a new publication every ten minutes,
 * at the same seconds past them (13:48:38, 13:58:38…). Asked at a steady pace of its own, the feed
 * gave each publication up to a whole pace late; asked besides just after each is due, it gives it
 * within the minute, in as many requests as before while the publisher keeps its time.
 *
 * <p>So the next publication is asked for from a little after it is due, at every tick, until it
 * comes or the publisher is seen to be late. That clock only ever adds a question. The feed is still
 * asked at the slow pace it was always asked at, whatever its publications say of their time: a
 * publisher that takes to another pace, or whose times are wrong, is read as often as before, and so
 * is one with no clock to go by (nothing read yet, a read that failed, a publisher that has stopped).
 * Pure logic, unit-tested.
 *
 * @param publishesEvery how often the publisher publishes; zero for a feed with no clock, which is
 *     then asked at the slow pace alone
 * @param slow the pace the feed is asked at whatever its clock says: the longest it goes unasked
 */
record PollCadence(Duration publishesEvery, Duration slow) {

    /**
     * How long after a publication is due it is first asked for: the publisher writes it at its own
     * second, and what serves it keeps the one before for some seconds more (33 on 13 Dec 2026, 8 on
     * the 25th).
     */
    static final Duration ONCE_DUE = Duration.ofSeconds(20);

    /** How long a publication that is due is asked for at every tick, before the publisher counts as late. */
    static final Duration EAGER_FOR = Duration.ofMinutes(2);

    /**
     * @param lastPublication the publisher's time of the publication last read; null before any
     * @param lastAsked when the feed was last asked, whatever it answered; null before the first time
     * @param failed whether that last time it could not be read
     */
    boolean due(Instant now, @Nullable Instant lastPublication, @Nullable Instant lastAsked, boolean failed) {
        if (lastAsked == null || !now.isBefore(lastAsked.plus(slow))) {
            return true;
        }
        if (lastPublication == null || failed || !publishesEvery.isPositive()) {
            return false;
        }
        Instant expected = lastPublication.plus(publishesEvery).plus(ONCE_DUE);
        return !now.isBefore(expected) && now.isBefore(expected.plus(EAGER_FOR));
    }
}
