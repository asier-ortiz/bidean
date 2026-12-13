package com.asierortiz.bidean.incidents;

import java.time.Instant;

/**
 * A new DATEX publication has been applied, whether or not anything changed: pages showing "published
 * 5 min ago" move on, and listeners can tell a quiet road from a stalled feed.
 *
 * @param active incidents active after applying it, in force or announced
 */
public record PublicationApplied(Instant publishedAt, int opened, int updated, int cleared, long active) {}
