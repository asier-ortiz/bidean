package com.asierortiz.bidean.feeds;

import java.util.List;

/** @param totalPages pages the day has; at least 1, even when it is empty */
public record FeedIncidencePage(int totalPages, List<FeedIncidence> incidences) {}
