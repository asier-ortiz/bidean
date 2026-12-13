package com.asierortiz.bidean.feeds;

import com.asierortiz.bidean.shared.KilometrePoint;
import com.asierortiz.bidean.shared.RoadCode;
import java.net.URI;
import org.jspecify.annotations.Nullable;

/**
 * A traffic camera as published, normalised.
 *
 * @param id {@code <sourceId>:<cameraId>}: camera ids are only unique per publisher
 * @param imageUrl absolute {@code http} or {@code https} URL of the latest snapshot; null when the
 *     camera has none or the publisher gives a relative path that cannot be resolved
 * @param position where the camera is, in the coordinate system the publisher used
 */
public record FeedCamera(
        String id,
        String sourceId,
        String name,
        @Nullable RoadCode road,
        @Nullable KilometrePoint km,
        @Nullable String address,
        @Nullable URI imageUrl,
        @Nullable FeedPosition position) {}
